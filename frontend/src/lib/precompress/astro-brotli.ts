import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";
import type { AstroIntegration } from "astro";

const COMPRESSIBLE_EXTENSIONS = new Set([
	".html",
	".css",
	".js",
	".mjs",
	".svg",
	".xml",
	".json",
	".txt",
	".webmanifest",
	".map",
]);
const MIN_SIZE = 1024;
const MAX_RATIO = 0.95;

const compress = promisify(brotliCompress);

export type BrotliStats = {
	written: number;
	skippedSmall: number;
	skippedRatio: number;
	inputBytes: number;
	outputBytes: number;
};

export const isCompressible = (file: string): boolean =>
	COMPRESSIBLE_EXTENSIONS.has(path.extname(file).toLowerCase());

const brotli = (data: Buffer): Promise<Buffer> =>
	compress(data, {
		params: {
			[constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
			[constants.BROTLI_PARAM_SIZE_HINT]: data.length,
		},
	});

const listCompressible = async (dir: string): Promise<string[]> => {
	const entries = await readdir(dir, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((entry) => entry.isFile() && isCompressible(entry.name))
		.map((entry) => path.join(entry.parentPath, entry.name));
	const sizes = await Promise.all(
		files.map(async (file) => (await stat(file)).size),
	);
	return files
		.map((file, i) => ({ file, size: sizes[i] }))
		.sort((a, b) => b.size - a.size)
		.map(({ file }) => file);
};

export const precompressBrotli = async (
	dir: string,
	concurrency = availableParallelism(),
): Promise<BrotliStats> => {
	const stats: BrotliStats = {
		written: 0,
		skippedSmall: 0,
		skippedRatio: 0,
		inputBytes: 0,
		outputBytes: 0,
	};
	const queue = await listCompressible(dir);
	const work = async () => {
		for (let file = queue.shift(); file; file = queue.shift()) {
			const data = await readFile(file);
			if (data.length < MIN_SIZE) {
				stats.skippedSmall++;
				continue;
			}
			const compressed = await brotli(data);
			if (compressed.length > data.length * MAX_RATIO) {
				stats.skippedRatio++;
				continue;
			}
			await writeFile(`${file}.br`, compressed);
			stats.written++;
			stats.inputBytes += data.length;
			stats.outputBytes += compressed.length;
		}
	};
	await Promise.all(Array.from({ length: concurrency }, work));
	return stats;
};

const mib = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;

export const astroBrotli = (): AstroIntegration => ({
	name: "brotli",
	hooks: {
		"astro:build:done": async ({ dir, logger }) => {
			const started = performance.now();
			const stats = await precompressBrotli(fileURLToPath(dir));
			const seconds = ((performance.now() - started) / 1000).toFixed(1);
			logger.info(
				`Wrote ${stats.written} .br files (${mib(stats.inputBytes)} -> ${mib(stats.outputBytes)}) in ${seconds}s; skipped ${stats.skippedSmall} under 1 KiB and ${stats.skippedRatio} that saved under 5%`,
			);
		},
	},
});
