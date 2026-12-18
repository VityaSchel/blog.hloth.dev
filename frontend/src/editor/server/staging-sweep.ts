import { readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const STAGING = /^postkit-(?:encode-|decode-)?[A-Za-z0-9]{6}$/;
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export const staleStaging = async (
	root = tmpdir(),
	now = Date.now(),
	maxAge = MAX_AGE_MS,
) => {
	const names = await readdir(root).catch(() => [] as string[]);
	const stale: string[] = [];
	for (const name of names.filter((entry) => STAGING.test(entry))) {
		const directory = path.join(root, name);
		const info = await stat(directory).catch(() => undefined);
		if (info?.isDirectory() && now - info.mtimeMs > maxAge)
			stale.push(directory);
	}
	return stale;
};

export const sweepStaging = async (
	root = tmpdir(),
	now = Date.now(),
	maxAge = MAX_AGE_MS,
) => {
	const stale = await staleStaging(root, now, maxAge);
	for (const directory of stale)
		await rm(directory, { recursive: true, force: true });
	return stale;
};
