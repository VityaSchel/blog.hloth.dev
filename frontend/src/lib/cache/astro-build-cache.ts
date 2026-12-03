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

export const astroBuildCache = (): AstroIntegration => ({
	name: "build-cache",
	hooks: {
		"astro:config:setup": async ({ command, config, logger }) => {
			if (command !== "build") return;
			const cacheDir = fileURLToPath(config.cacheDir);
			const cleared = await clearCarryOver(cacheDir);
			logger.info(
				`Cleared ${cleared.join(", ") || "nothing"} from ${cacheDir}`,
			);
		},
	},
});
