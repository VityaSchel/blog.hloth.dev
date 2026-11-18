import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { baseRoot, frontendRoot } from "./paths";

export type Fingerprint = Record<string, string>;

export type ContentChanges = { guarded: string[]; authorEdits: string[] };

const filesUnder = async (directory: string): Promise<string[]> => {
	const entries = await readdir(directory, { withFileTypes: true });
	const nested = await Promise.all(
		entries
			.filter((entry) => entry.name !== ".git")
			.map((entry) => {
				const full = path.join(directory, entry.name);
				if (entry.isDirectory()) return filesUnder(full);
				return entry.isFile() ? [full] : [];
			}),
	);
	return nested.flat();
};

export const fingerprintContent = async (
	content: string,
): Promise<Fingerprint> => {
	const prints: Fingerprint = {};
	for (const file of (await filesUnder(content)).sort()) {
		const [bytes, info] = await Promise.all([readFile(file), stat(file)]);
		prints[path.relative(content, file).split(path.sep).join("/")] =
			`${createHash("sha256").update(bytes).digest("hex")}@${info.mtimeMs}`;
	}
	return prints;
};

export const slugOf = (file: string) => file.split("/").slice(0, 2).join("/");

const entriesOf = async (directory: string) => {
	try {
		return await readdir(directory, { withFileTypes: true });
	} catch {
		return [];
	}
};

export const contentSlugs = async (content: string): Promise<string[]> => {
	const slugs: string[] = [];
	for (const collection of await entriesOf(content)) {
		if (!collection.isDirectory() || collection.name === ".git") continue;
		for (const entry of await entriesOf(path.join(content, collection.name)))
			slugs.push(`${collection.name}/${entry.name}`);
	}
	return slugs.sort();
};

export const rootContent = (root: string) =>
	path.join(root, "frontend/src/content");

export const rootSlugs = async (roots: string[]): Promise<string[]> => {
	const lists = await Promise.all(
		roots.map((root) => contentSlugs(rootContent(root))),
	);
	return [...new Set(lists.flat())].sort();
};

export const compareContent = (
	before: Fingerprint,
	after: Fingerprint,
	slugs: Iterable<string>,
): ContentChanges => {
	const guardedSlugs = new Set(slugs);
	const names = new Set([...Object.keys(before), ...Object.keys(after)]);
	const changed = [...names]
		.filter((name) => before[name] !== after[name])
		.sort();
	return {
		guarded: changed.filter((name) => guardedSlugs.has(slugOf(name))),
		authorEdits: changed.filter((name) => !guardedSlugs.has(slugOf(name))),
	};
};

export const contentVerdict = ({ guarded, authorEdits }: ContentChanges) => ({
	info: authorEdits.length
		? `[e2e] author edits during the run: ${authorEdits.join(", ")}`
		: undefined,
	error: guarded.length
		? `src/content changed during the run under e2e fixture slugs: ${guarded.join(", ")}`
		: undefined,
});

export const contentGuard = (content: string, record: string) => ({
	record: async () =>
		writeFile(record, JSON.stringify(await fingerprintContent(content))),
	changes: async (slugs: Iterable<string>): Promise<ContentChanges> =>
		compareContent(
			JSON.parse(await readFile(record, "utf8")) as Fingerprint,
			await fingerprintContent(content),
			slugs,
		),
});

export const realContentGuard = contentGuard(
	path.join(frontendRoot, "src/content"),
	path.join(baseRoot, "content-fingerprint.json"),
);
