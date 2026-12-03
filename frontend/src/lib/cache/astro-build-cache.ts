import { existsSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

type Env = Record<string, string | undefined>;

const KEPT_ENTRY = "assets";

const listDir = (dir: string): Promise<string[]> =>
	readdir(dir).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ENOENT") return [];
		throw error;
	});

export const astroBuildCacheDir = (
	{ BUILD_CACHE_DIR }: Env = process.env,
	cwd = process.cwd(),
): string | undefined =>
	BUILD_CACHE_DIR ? path.resolve(cwd, BUILD_CACHE_DIR, "astro") : undefined;

export const clearCarryOver = async (cacheDir: string): Promise<string[]> => {
	const cleared = (await listDir(cacheDir))
		.filter((name) => name !== KEPT_ENTRY)
		.sort();
	await Promise.all(
		cleared.map((name) =>
			rm(path.join(cacheDir, name), { recursive: true, force: true }),
		),
	);
	return cleared;
};

export const pruneImageCache = async (
	imageCacheDir: string,
	outputAssetsDir: string,
): Promise<{ kept: number; pruned: number }> => {
	const entries = await listDir(imageCacheDir);
	const unused = entries.filter(
		(name) =>
			!existsSync(path.join(outputAssetsDir, name.replace(/\.json$/, ""))),
	);
	await Promise.all(
		unused.map((name) =>
			rm(path.join(imageCacheDir, name), { recursive: true, force: true }),
		),
	);
	return { kept: entries.length - unused.length, pruned: unused.length };
};

export const astroBuildCache = (): AstroIntegration => {
	let cacheDir: string | undefined;
	let assetsDir = "_astro";
	return {
		name: "build-cache",
		hooks: {
			"astro:config:setup": async ({ command, config, logger }) => {
				if (command !== "build") return;
				cacheDir = fileURLToPath(config.cacheDir);
				assetsDir = config.build.assets;
				const cleared = await clearCarryOver(cacheDir);
				logger.info(
					`Cleared ${cleared.join(", ") || "nothing"} from ${cacheDir}`,
				);
			},
			"astro:build:done": async ({ dir, logger }) => {
				if (!cacheDir) return;
				const { kept, pruned } = await pruneImageCache(
					path.join(cacheDir, KEPT_ENTRY),
					path.join(fileURLToPath(dir), assetsDir),
				);
				logger.info(`Kept ${kept} image cache entries, pruned ${pruned}`);
			},
		},
	};
};
