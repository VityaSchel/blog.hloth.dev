import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { posterMilliseconds, posterName, storedUpload } from "./naming";

const STEM = "6e192cfca222de72";
const root = await mkdtemp(path.join(tmpdir(), "postkit-frame-naming-"));
afterAll(() => rm(root, { recursive: true, force: true }));

describe("poster names", () => {
	test("put the frame's start in the name, so every frame gets a new file", () => {
		expect(posterName(STEM, 1200)).toBe(`${STEM}-poster-1200ms.avif`);
		expect(posterName(STEM, 0)).toBe(`${STEM}-poster-0ms.avif`);
	});

	test("read the chosen time back, and 0 for the upload's first-frame poster", () => {
		expect(posterMilliseconds(STEM, `${STEM}-poster-1200ms.avif`)).toBe(1200);
		expect(posterMilliseconds(STEM, `./${STEM}-poster.avif`)).toBe(0);
	});

	test("know nothing about a picture that isn't this video's poster", () => {
		expect(posterMilliseconds(STEM, "a47d9fb733594a52.avif")).toBeNull();
		expect(posterMilliseconds(STEM, "7bbc69fc62a1eb42-poster.avif")).toBeNull();
		expect(posterMilliseconds(STEM, `${STEM}-poster-12.avif`)).toBeNull();
	});
});

describe("storedUpload", () => {
	const post = "w0-markdown";
	const directory = path.join(root, post);

	test("is null without an originals folder", async () => {
		expect(await storedUpload(root, "missing", STEM)).toBeNull();
	});

	test("prefers the -upload file and ignores pictures and other videos", async () => {
		await mkdir(directory, { recursive: true });
		for (const name of [
			`${STEM}-clip.mp4`,
			`${STEM}-upload.mov`,
			`${STEM}-original.jpg`,
			"0000000000000000-upload.mov",
		])
			await writeFile(path.join(directory, name), "");
		expect(await storedUpload(root, post, STEM)).toBe(
			path.join(directory, `${STEM}-upload.mov`),
		);
	});

	test("takes another stored copy of the same upload", async () => {
		await rm(path.join(directory, `${STEM}-upload.mov`));
		expect(await storedUpload(root, post, STEM)).toBe(
			path.join(directory, `${STEM}-clip.mp4`),
		);
	});
});
