import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "bun:test";
import { repoRoot } from "./paths";
import { storyMedia } from "./story-media";

const fixtures = path.join(repoRoot, "editor/src/gallery/fixtures");

test("the album fixture brings its three pictures", async () => {
	const source = await readFile(path.join(fixtures, "album.mdx"), "utf8");
	expect(Object.keys(storyMedia(source))).toEqual([
		"banner.avif",
		"f0a77f269fae089b.avif",
		"a47d9fb733594a52-680w.avif",
	]);
});

test("a fixture without imports brings nothing", () => {
	expect(storyMedia("Just a paragraph.\n")).toEqual({});
});

test("every picture a story fixture imports exists", async () => {
	for (const file of await readdir(fixtures)) {
		if (!file.endsWith(".mdx")) continue;
		const source = await readFile(path.join(fixtures, file), "utf8");
		for (const from of Object.values(storyMedia(source)))
			expect(existsSync(from), `${file}: ${from}`).toBe(true);
	}
});
