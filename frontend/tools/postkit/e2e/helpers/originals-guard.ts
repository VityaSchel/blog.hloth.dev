import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export const sharedOriginals = path.join(
	homedir(),
	"Library/Application Support/postkit/originals",
);

const e2eSlug = /^(w\d+-.+|e2e(-.+)?|markdown|live-draft)$/;

export type OriginalsSnapshot = Map<string, number>;

const entries = (root: string) => {
	try {
		return readdirSync(root);
	} catch {
		return [];
	}
};

const modified = (target: string) => {
	try {
		return statSync(target).mtimeMs;
	} catch {
		return 0;
	}
};

export const snapshotOriginals = (root = sharedOriginals): OriginalsSnapshot =>
	new Map(
		entries(root)
			.filter((name) => e2eSlug.test(name))
			.map((name) => [name, modified(path.join(root, name))]),
	);

export const originalsWrites = (
	before: OriginalsSnapshot,
	root = sharedOriginals,
) =>
	[...snapshotOriginals(root)]
		.filter(([name, mtime]) => mtime > (before.get(name) ?? -1))
		.map(([name]) => path.join(root, name));

export const originalsError = (written: string[]) =>
	`an e2e run wrote originals outside its root (${written.join(", ")}): with POSTKIT_E2E=1 the media pipeline must keep originals under POSTKIT_E2E_ROOT/originals`;
