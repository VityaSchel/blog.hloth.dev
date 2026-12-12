import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	forgetUploads,
	reconcileAssets,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";

const FIRST = ["a.webm", "a-hvc1.mp4", "a-poster.avif"];
const SECOND = ["b.webm", "b-hvc1.mp4", "b-poster.avif"];
const IMAGE = ["c.avif", "c-680w.avif", "c-1360w.avif"];

const video = (src: string, hvc1: string, poster: string) =>
	[
		`import video from "./${src}";`,
		`import video2 from "./${hvc1}";`,
		`import videoPoster from "./${poster}";`,
		"",
		"<Video src={video} srcHvc1={video2} poster={videoPoster} />",
		"",
	].join("\n");

const ORIGINAL = video("a.webm", "a-hvc1.mp4", "a-poster.avif");
const REPLACED = video("a.webm", "b-hvc1.mp4", "a-poster.avif");

let directory = "";

const inPost = (...files: string[]) =>
	files.map((file) => existsSync(path.join(directory, file)));
const inTrash = (...files: string[]) =>
	files.map((file) => existsSync(path.join(trashDirectory(directory), file)));
const save = (source: string, acknowledged: string[] = []) =>
	reconcileAssets(directory, source, acknowledged, async () => undefined);

beforeEach(async () => {
	directory = await mkdtemp(path.join(tmpdir(), "asset-variant-"));
	for (const file of [...FIRST, ...SECOND, ...IMAGE])
		await writeFile(path.join(directory, file), file);
	trackUpload(directory, FIRST);
	await save(ORIGINAL, ["a.webm"]);
});

afterEach(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
	await rm(directory, { recursive: true, force: true });
});

describe("a variant upload keeps only what the post imports", () => {
	test("the unused companions and the replaced variant go to the trash", async () => {
		trackUpload(directory, SECOND);
		await save(REPLACED, ["b.webm"]);
		expect(inPost(...FIRST)).toEqual([true, false, true]);
		expect(inPost(...SECOND)).toEqual([false, true, false]);
		expect(inTrash("a-hvc1.mp4", "b.webm", "b-poster.avif")).toEqual([
			true,
			true,
			true,
		]);
	});

	test("⌘Z and ⇧⌘Z swap the variant without bringing the companions back", async () => {
		trackUpload(directory, SECOND);
		await save(REPLACED, ["b.webm"]);
		await save(ORIGINAL);
		expect(inPost(...FIRST)).toEqual([true, true, true]);
		expect(inPost(...SECOND)).toEqual([false, false, false]);
		await save(REPLACED);
		expect(inPost(...FIRST)).toEqual([true, false, true]);
		expect(inPost(...SECOND)).toEqual([false, true, false]);
	});

	test("an image keeps its widths while its file is imported", async () => {
		trackUpload(directory, IMAGE);
		const source = `${ORIGINAL}\nimport img from "./c.avif";\n\n<Image src={img} />\n`;
		await save(source, ["c.avif"]);
		await save(`${source}\nMore.\n`);
		expect(inPost(...IMAGE)).toEqual([true, true, true]);
		expect(inPost(...FIRST)).toEqual([true, true, true]);
	});
});
