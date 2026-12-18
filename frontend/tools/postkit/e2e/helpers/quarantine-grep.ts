import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const QUARANTINE_FILE = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../quarantine.json",
);

export type QuarantineEntry = {
	id: string;
	browser: string;
	reason: string;
	since: string;
	expires: string;
	owner: string;
	tests?: string[];
};

export const quarantineEntries = (): QuarantineEntry[] =>
	JSON.parse(readFileSync(QUARANTINE_FILE, "utf8"));

const NOTHING = /$^/;

export const quarantineGrep = () => {
	const patterns = quarantineEntries().flatMap((entry) => entry.tests ?? []);
	return patterns.length
		? new RegExp(patterns.map((pattern) => `(?:${pattern})`).join("|"))
		: NOTHING;
};
