import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { AstroIntegration } from "astro";
import {
	astroBuildCache,
	astroBuildCacheDir,
	clearCarryOver,
	pruneImageCache,
} from "./astro-build-cache";

const root = await mkdtemp(path.join(tmpdir(), "astro-build-cache-"));
afterAll(() => rm(root, { recursive: true, force: true }));

let dirs = 0;
const tree = async (files: string[]) => {
	const dir = path.join(root, `${dirs++}`);
	await mkdir(dir, { recursive: true });
	for (const file of files) {
		await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
		await writeFile(path.join(dir, file), file);
	}
	return dir;
};

const list = async (dir: string): Promise<string[]> =>
	(await readdir(dir, { recursive: true })).sort();

const CARRIED_OVER = [
	"assets/photo.Ab12Cd34_Z1y2X3.avif",
	"assets/thumb.Ef56Gh78_W4v5U6.webp",
	"data-store.json",
	"incremental-build.json",
	"vite-sync/deps/_metadata.json",
];

describe("astroBuildCacheDir", () => {
	const cwd = "/srv/checkout/frontend";

	test("is unset without BUILD_CACHE_DIR", () => {
		expect(astroBuildCacheDir({}, cwd)).toBeUndefined();
		expect(astroBuildCacheDir({ BUILD_CACHE_DIR: "" }, cwd)).toBeUndefined();
	});

	test("puts Astro's cache in an astro folder under BUILD_CACHE_DIR", () => {
		expect(
			astroBuildCacheDir({ BUILD_CACHE_DIR: "/var/cache/blog" }, cwd),
		).toBe("/var/cache/blog/astro");
	});

	test("resolves a relative BUILD_CACHE_DIR against the working directory", () => {
		expect(astroBuildCacheDir({ BUILD_CACHE_DIR: "../.cache/" }, cwd)).toBe(
			"/srv/checkout/.cache/astro",
		);
	});
});

describe("clearCarryOver", () => {
	test("removes everything except the image cache", async () => {
		const dir = await tree(CARRIED_OVER);
		expect(await clearCarryOver(dir)).toEqual([
			"data-store.json",
			"incremental-build.json",
			"vite-sync",
		]);
		expect(await list(dir)).toEqual([
			"assets",
			"assets/photo.Ab12Cd34_Z1y2X3.avif",
			"assets/thumb.Ef56Gh78_W4v5U6.webp",
		]);
	});

	test("ignores a cache folder that does not exist yet", async () => {
		expect(await clearCarryOver(path.join(root, "missing"))).toEqual([]);
	});
});

describe("pruneImageCache", () => {
	test("keeps only entries whose output exists", async () => {
		const cache = await tree([
			"used.Ab12Cd34_Z1y2X3.avif",
			"unused.Ef56Gh78_W4v5U6.webp",
			"remote_Q7r8S9.webp.json",
			"remote_Q7r8S9.webp",
			"gone_T1u2V3.jpg.json",
		]);
		const output = await tree([
			"used.Ab12Cd34_Z1y2X3.avif",
			"remote_Q7r8S9.webp",
		]);
		expect(await pruneImageCache(cache, output)).toEqual({
			kept: 3,
			pruned: 2,
		});
		expect(await list(cache)).toEqual([
			"remote_Q7r8S9.webp",
			"remote_Q7r8S9.webp.json",
			"used.Ab12Cd34_Z1y2X3.avif",
		]);
	});

	test("ignores an image cache that does not exist yet", async () => {
		const output = await tree(["used.avif"]);
		expect(await pruneImageCache(path.join(root, "missing"), output)).toEqual({
			kept: 0,
			pruned: 0,
		});
	});
});

describe("astroBuildCache", () => {
	type Hooks = Required<AstroIntegration["hooks"]>;
	const logger = { info: () => {} };

	const run = async (command: string, cacheDir: string, outDir: string) => {
		const { hooks } = astroBuildCache();
		await (hooks as Hooks)["astro:config:setup"]({
			command,
			config: {
				cacheDir: pathToFileURL(`${cacheDir}/`),
				build: { assets: "_astro" },
			},
			logger,
		} as never);
		await (hooks as Hooks)["astro:build:done"]({
			dir: pathToFileURL(`${outDir}/`),
			logger,
		} as never);
	};

	test("clears carried-over files and prunes after a build", async () => {
		const cache = await tree(CARRIED_OVER);
		const output = await tree(["_astro/photo.Ab12Cd34_Z1y2X3.avif"]);
		await run("build", cache, output);
		expect(await list(cache)).toEqual([
			"assets",
			"assets/photo.Ab12Cd34_Z1y2X3.avif",
		]);
	});

	test.each(["dev", "sync", "preview"])(
		"leaves the cache alone in %s",
		async (command) => {
			const cache = await tree(CARRIED_OVER);
			const output = await tree([]);
			await run(command, cache, output);
			expect(await list(cache)).toEqual([
				"assets",
				"assets/photo.Ab12Cd34_Z1y2X3.avif",
				"assets/thumb.Ef56Gh78_W4v5U6.webp",
				"data-store.json",
				"incremental-build.json",
				"vite-sync",
				"vite-sync/deps",
				"vite-sync/deps/_metadata.json",
			]);
		},
	);
});
