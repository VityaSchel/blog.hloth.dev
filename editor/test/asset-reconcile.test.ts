import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	forgetUploads,
	reconcileAssets,
	restartRun,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";

const FILES = ["abc.avif", "abc-680w.avif", "abc-1360w.avif"];
const IMPORTED = `import img from "./abc.avif";\n\n<Image src={img} />\n`;
const EMPTY = "Just text.\n";

let directory = "";
const writes: string[] = [];

const present = () =>
	FILES.map((file) => existsSync(path.join(directory, file)));
const save = (source: string, acknowledged: string[] = []) =>
	reconcileAssets(directory, source, acknowledged, async () => {
		writes.push(present().join());
	});

beforeEach(async () => {
	directory = await mkdtemp(path.join(tmpdir(), "asset-trash-"));
	for (const file of FILES) await writeFile(path.join(directory, file), file);
	writes.length = 0;
});

afterEach(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
	await rm(directory, { recursive: true, force: true });
});

describe("reconcileAssets", () => {
	test("keeps an upload that has never been referenced", async () => {
		trackUpload(directory, FILES);
		await save(EMPTY);
		expect(present()).toEqual([true, true, true]);
	});

	test("trashes the file and its variants after the reference is gone", async () => {
		trackUpload(directory, FILES);
		await save(IMPORTED);
		await save(EMPTY);
		expect(present()).toEqual([false, false, false]);
		expect(writes.at(-1)).toBe("true,true,true");
		for (const file of FILES)
			expect(existsSync(path.join(trashDirectory(directory), file))).toBe(true);
	});

	test("trashes an acknowledged upload whose insert was undone before any save", async () => {
		trackUpload(directory, FILES);
		await save(EMPTY, ["abc.avif"]);
		expect(present()).toEqual([false, false, false]);
		await save(IMPORTED);
		expect(present()).toEqual([true, true, true]);
	});

	test("restores every file before a redo writes the reference back", async () => {
		trackUpload(directory, FILES);
		await save(IMPORTED);
		await save(EMPTY);
		await save(IMPORTED);
		expect(writes.at(-1)).toBe("true,true,true");
		expect(present()).toEqual([true, true, true]);
	});

	test("counts a frontmatter reference as a use", async () => {
		trackUpload(directory, FILES);
		await save(`---\nbanner: "./abc.avif"\n---\n`);
		await save(`---\nbanner: './abc.avif'\n---\n`);
		expect(present()).toEqual([true, true, true]);
	});

	test("never touches files it did not track", async () => {
		await save(IMPORTED);
		await save(EMPTY);
		expect(present()).toEqual([true, true, true]);
	});

	test("ignores uploads with names outside the post directory", async () => {
		trackUpload(directory, ["../escape.avif"]);
		await save(`import x from "./../escape.avif";\n`);
		await save(EMPTY);
		expect(present()).toEqual([true, true, true]);
	});

	test("keeps a replaced banner until the next server run, then trashes it", async () => {
		trackUpload(directory, FILES);
		await save(`---\nbanner: "./abc.avif"\n---\n`);
		await save(`---\nbanner: "./other.avif"\n---\n`);
		await save(`---\nbanner: "./other.avif"\n---\nMore.\n`);
		expect(present()).toEqual([true, true, true]);
		restartRun();
		forgetUploads(directory);
		await save(`---\nbanner: "./other.avif"\n---\n`);
		expect(present()).toEqual([false, false, false]);
		for (const file of FILES)
			expect(existsSync(path.join(trashDirectory(directory), file))).toBe(true);
	});

	test("a deferred banner that is referenced again stays", async () => {
		trackUpload(directory, FILES);
		await save(`---\nbanner: "./abc.avif"\n---\n`);
		await save(EMPTY);
		restartRun();
		forgetUploads(directory);
		await save(`---\nbanner: "./abc.avif"\n---\n`);
		expect(present()).toEqual([true, true, true]);
		await save(EMPTY);
		expect(present()).toEqual([true, true, true]);
	});
});
