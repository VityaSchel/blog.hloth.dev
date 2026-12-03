import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileRevision } from ".";

const dir = await mkdtemp(path.join(tmpdir(), "file-revision-"));
afterAll(() => rm(dir, { recursive: true, force: true }));

let files = 0;
const fixture = async (contents: string | Uint8Array) => {
	const file = path.join(dir, `${files++}`, "image.avif");
	await Bun.write(file, contents);
	return file;
};

const sha256 = (contents: string | Uint8Array) =>
	createHash("sha256").update(contents).digest("hex");

describe("fileRevision", () => {
	test("is the sha256 of the file bytes", async () => {
		const file = await fixture("pixels");
		expect(await fileRevision(file)).toBe(sha256("pixels"));
	});

	test("hashes files larger than one read chunk", async () => {
		const contents = new Uint8Array(3 * (1 << 20) + 17).map((_, i) => i % 251);
		const file = await fixture(contents);
		expect(await fileRevision(file)).toBe(sha256(contents));
	});

	test("matches across checkout paths and mtimes", async () => {
		const first = await fixture("same bytes");
		const second = await fixture("same bytes");
		await utimes(second, new Date(2020, 0, 1), new Date(2020, 0, 1));
		expect(await fileRevision(second)).toBe(await fileRevision(first));
	});

	test("changes when the bytes change in place", async () => {
		const file = await fixture("before");
		const before = await fileRevision(file);
		await writeFile(file, "after!");
		await utimes(file, new Date(2030, 0, 1), new Date(2030, 0, 1));
		expect(await fileRevision(file)).not.toBe(before);
		expect(await fileRevision(file)).toBe(sha256("after!"));
	});

	test("reuses the digest while size and mtime stay the same", async () => {
		const file = await fixture("first");
		const mtime = new Date(2024, 5, 1);
		await utimes(file, mtime, mtime);
		const digest = await fileRevision(file);
		await writeFile(file, "other");
		await utimes(file, mtime, mtime);
		expect(await fileRevision(file)).toBe(digest);
	});

	test("rejects a missing file and hashes it once it exists", async () => {
		const file = path.join(dir, "missing.avif");
		await expect(fileRevision(file)).rejects.toThrow();
		await Bun.write(file, "late");
		expect(await fileRevision(file)).toBe(sha256("late"));
	});
});
