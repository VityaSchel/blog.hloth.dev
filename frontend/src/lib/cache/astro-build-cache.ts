import path from "node:path";

type Env = Record<string, string | undefined>;

export const astroBuildCacheDir = (
	{ BUILD_CACHE_DIR }: Env = process.env,
	cwd = process.cwd(),
): string | undefined =>
	BUILD_CACHE_DIR ? path.resolve(cwd, BUILD_CACHE_DIR, "astro") : undefined;
