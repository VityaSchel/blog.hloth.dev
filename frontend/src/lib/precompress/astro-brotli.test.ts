import { afterAll, describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { isCompressible, precompressBrotli } from "./astro-brotli";

const root = await mkdtemp(path.join(tmpdir(), "astro-brotli-"));
afterAll(() => rm(root, { recursive: true, force: true }));

const text = (bytes: number) =>
	"<p>Climbing up my twenties and Mount Teide.</p>\n"
		.repeat(Math.ceil(bytes / 48))
		.slice(0, bytes);

const files: Record<string, string | Buffer> = {
	"index.html": text(8192),
	"i-am-21/index.html": text(65536),
	"_astro/page.js": text(4096),
	"_astro/small.css": text(512),
	"_astro/random.js": randomBytes(4096),
	"_astro/photo.avif": text(8192),
	"_astro/font.woff2": text(8192),
	"site.webmanifest": text(2048),
};

describe("isCompressible", () => {
	test("accepts text formats and rejects media and fonts", () => {
		expect(isCompressible("a/b.HTML")).toBe(true);
		expect(isCompressible("sitemap.xml")).toBe(true);
		expect(isCompressible("app.js.map")).toBe(true);
		expect(isCompressible("photo.avif")).toBe(false);
		expect(isCompressible("clip.mp4")).toBe(false);
		expect(isCompressible("font.woff2")).toBe(false);
		expect(isCompressible("index.html.br")).toBe(false);
	});
});

for (const [file, content] of Object.entries(files)) {
	await mkdir(path.dirname(path.join(root, file)), { recursive: true });
	await writeFile(path.join(root, file), content);
}
const stats = await precompressBrotli(root, 2);
const written = (await readdir(root, { recursive: true }))
	.filter((file) => file.endsWith(".br"))
	.sort();

describe("precompressBrotli", () => {
	test("writes a .br beside each compressible file of 1 KiB or more", () => {
		expect(written).toEqual([
			"_astro/page.js.br",
			"i-am-21/index.html.br",
			"index.html.br",
			"site.webmanifest.br",
		]);
	});

	test("skips small files and files that shrink by less than 5%", () => {
		expect(stats).toMatchObject({
			written: 4,
			skippedSmall: 1,
			skippedRatio: 1,
		});
	});

	test("decompresses to the original bytes", async () => {
		for (const file of written) {
			const original = await readFile(path.join(root, file.slice(0, -3)));
			const compressed = await readFile(path.join(root, file));
			expect(brotliDecompressSync(compressed).equals(original)).toBe(true);
			expect(compressed.length).toBeLessThan(original.length);
		}
	});
});
