import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { baseRoot, frontendRoot } from "./paths";

const content = path.join(frontendRoot, "src/content");
const record = path.join(baseRoot, "content-fingerprint.json");

type Fingerprint = Record<string, string>;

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

const fingerprintContent = async (): Promise<Fingerprint> => {
	const prints: Fingerprint = {};
	for (const file of (await filesUnder(content)).sort()) {
		const [bytes, info] = await Promise.all([readFile(file), stat(file)]);
		prints[path.relative(content, file)] =
			`${createHash("sha256").update(bytes).digest("hex")}@${info.mtimeMs}`;
	}
	return prints;
};

export const recordFingerprint = async () =>
	writeFile(record, JSON.stringify(await fingerprintContent()));

const recordedFingerprint = async (): Promise<Fingerprint> =>
	JSON.parse(await readFile(record, "utf8")) as Fingerprint;

export const fingerprintChanges = async (): Promise<string[]> => {
	const before = await recordedFingerprint();
	const after = await fingerprintContent();
	const names = new Set([...Object.keys(before), ...Object.keys(after)]);
	return [...names].filter((name) => before[name] !== after[name]).sort();
};
