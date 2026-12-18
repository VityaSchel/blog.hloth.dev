import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	contentGuard,
	contentVerdict,
	rootSlugs,
	slugOf,
} from "./content-fingerprint";

let scratch = "";
let content = "";
let e2eRoot = "";

const put = async (directory: string, file: string, text: string) => {
	await mkdir(path.dirname(path.join(directory, file)), { recursive: true });
	await writeFile(path.join(directory, file), text);
};

const guardFor = () =>
	contentGuard(content, path.join(scratch, "content-fingerprint.json"));

const runWith = async (during: () => Promise<void>) => {
	const guard = guardFor();
	await guard.record();
	await during();
	return contentVerdict(await guard.changes(await rootSlugs([e2eRoot])));
};

beforeEach(async () => {
	scratch = await mkdtemp(path.join(tmpdir(), "postkit-content-guard-"));
	content = path.join(scratch, "posts");
	e2eRoot = path.join(scratch, "e2e-root");
	await put(content, "blog/i-am-20/index.mdx", "published");
	await put(content, "drafts/i-have-mold/index.mdx", "author draft");
	await put(content, "drafts/markdown/index.mdx", "real draft");
	await put(content, "drafts/e2e/index.mdx", "stray");
	await put(content, ".git/HEAD", "ref");
	const fixtures = path.join(e2eRoot, "frontend/src/content");
	await mkdir(path.join(fixtures, "blog"), { recursive: true });
	for (const slug of ["markdown", "e2e", "w0-markdown", "gallery-small"])
		await put(fixtures, `drafts/${slug}/index.mdx`, "fixture");
});

afterEach(async () => {
	await rm(scratch, { recursive: true, force: true });
});

describe("content guard", () => {
	test("slugs come from the e2e roots, collection and entry", async () => {
		expect(await rootSlugs([e2eRoot, path.join(scratch, "missing")])).toEqual([
			"drafts/e2e",
			"drafts/gallery-small",
			"drafts/markdown",
			"drafts/w0-markdown",
		]);
		expect(slugOf("drafts/markdown/media/a.avif")).toBe("drafts/markdown");
		expect(slugOf("avif.sh")).toBe("avif.sh");
	});

	test("an edit to an author post passes with one info line", async () => {
		const verdict = await runWith(async () => {
			await put(content, "drafts/i-have-mold/index.mdx", "edited");
			await put(content, "previews/link-1.json", "{}");
			await put(content, ".git/HEAD", "moved");
		});
		expect(verdict.error).toBeUndefined();
		expect(verdict.info).toBe(
			"[e2e] author edits during the run: drafts/i-have-mold/index.mdx, previews/link-1.json",
		);
	});

	test("a new file under a fixture slug fails", async () => {
		const verdict = await runWith(() =>
			put(content, "drafts/w0-markdown/index.mdx", "misrouted"),
		);
		expect(verdict.error).toBe(
			"src/content changed during the run under e2e fixture slugs: drafts/w0-markdown/index.mdx",
		);
	});

	test("a changed file under a fixture slug fails, author edits stay info", async () => {
		const verdict = await runWith(async () => {
			await put(content, "drafts/markdown/index.mdx", "saved by e2e");
			await put(content, "blog/i-am-20/index.mdx", "author fix");
		});
		expect(verdict.error).toContain("drafts/markdown/index.mdx");
		expect(verdict.info).toContain("blog/i-am-20/index.mdx");
	});

	test("a deleted fixture-slug file fails", async () => {
		const verdict = await runWith(() =>
			rm(path.join(content, "drafts/e2e/index.mdx")),
		);
		expect(verdict.error).toContain("drafts/e2e/index.mdx");
		expect(verdict.info).toBeUndefined();
	});

	test("no change gives neither line", async () => {
		expect(await runWith(async () => {})).toEqual({
			info: undefined,
			error: undefined,
		});
	});
});
