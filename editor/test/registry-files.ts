import { readdirSync } from "node:fs";
import { join } from "node:path";
import { entriesOf } from "../src/commands/collect";
import type { CommandEntry } from "../src/commands/types";

export const ENTRIES_DIR = join(import.meta.dir, "../src/commands/entries");

export const entryFileNames = () =>
	readdirSync(ENTRIES_DIR)
		.filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts"))
		.sort();

export type EntryFile = { file: string; entries: CommandEntry[] };

export const loadEntryFiles = async (): Promise<EntryFile[]> =>
	Promise.all(
		entryFileNames().map(async (file) => ({
			file,
			entries: entriesOf(await import(join(ENTRIES_DIR, file))),
		})),
	);

export const loadAll = async () =>
	(await loadEntryFiles()).flatMap(({ entries }) => entries);
