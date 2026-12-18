import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	assetModuleId,
	forgetUploads,
	reconcileAssets,
	resolveAsset,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";

const FILES = ["abc.avif", "abc-680w.avif"];
const IMPORTED = `import img from "./abc.avif";\n`;

let directory = "";
const save = (source: string) =>
	reconcileAssets(directory, source, [], async () => {});

beforeEach(async () => {
	directory = await mkdtemp(path.join(tmpdir(), "asset-resolve-"));
	for (const file of FILES) await writeFile(path.join(directory, file), file);
	trackUpload(directory, FILES);
});

afterEach(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
	await rm(directory, { recursive: true, force: true });
});

describe("render resolves media from the trash", () => {
	test("a file in the post resolves to the post", () => {
		expect(resolveAsset(directory, "./abc.avif")).toBe(
			path.join(directory, "abc.avif"),
		);
	});

	test("a deleted upload resolves to its trashed copy, read only", async () => {
		await save(IMPORTED);
		await save("");
		const trashed = path.join(trashDirectory(directory), "abc.avif");
		expect(resolveAsset(directory, "./abc.avif")).toBe(trashed);
		expect(resolveAsset(directory, "abc.avif")).toBe(trashed);
		expect(existsSync(path.join(directory, "abc.avif"))).toBe(false);
		expect(existsSync(trashed)).toBe(true);
	});

	test("after the save restores it, the post copy wins and the trashed copy stays readable", async () => {
		await save(IMPORTED);
		await save("");
		await save(IMPORTED);
		expect(resolveAsset(directory, "./abc.avif")).toBe(
			path.join(directory, "abc.avif"),
		);
		expect(existsSync(path.join(trashDirectory(directory), "abc.avif"))).toBe(
			true,
		);
	});

	test("names outside the post or the trash never resolve", async () => {
		await save(IMPORTED);
		await save("");
		expect(resolveAsset(directory, "./missing.avif")).toBeUndefined();
		expect(resolveAsset(directory, "../abc.avif")).toBeUndefined();
		expect(resolveAsset(directory, "./sub/../../abc.avif")).toBeUndefined();
	});

	test("the render route imports a post file by its glob key and a trashed one through /@fs", async () => {
		const root = path.dirname(directory);
		expect(assetModuleId(path.join(directory, "abc.avif"), root)).toBe(
			`/${path.basename(directory)}/abc.avif`,
		);
		await save(IMPORTED);
		await save("");
		const trashed = resolveAsset(directory, "./abc.avif")!;
		expect(assetModuleId(trashed, directory)).toBe(`/@fs${trashed}`);
	});
});
