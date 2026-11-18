import type { Command } from "prosemirror-state";
import {
	normalizeShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import { collectEntries, lazyList } from "./collect";
import { entryModules } from "./entry-modules";
import { keysOn, type CommandEntry, type Scope } from "./types";

export const registry: CommandEntry[] = lazyList(() =>
	collectEntries(entryModules()),
);

export const entryById = (id: string, entries = registry) =>
	entries.find((entry) => entry.id === id);

export const entriesIn = (scope: Scope, entries = registry) =>
	entries.filter((entry) => entry.when.includes(scope));

export const shownKeys = (id: string, entries = registry) =>
	entryById(id, entries)?.keys[0];

export const keymapFor = (
	scope: Scope,
	platform: Platform,
	entries = registry,
): Record<string, Command> =>
	Object.fromEntries(
		entriesIn(scope, entries).flatMap((entry) => {
			const run = entry.run;
			return run ? keysOn(entry, platform).map((keys) => [keys, run]) : [];
		}),
	);

export type Conflict = { scope: Scope; chord: string; ids: string[] };

export const conflicts = (
	entries: CommandEntry[],
	platform: Platform,
): Conflict[] => {
	const bound = new Map<string, Conflict>();
	for (const entry of entries) {
		const chords = new Set(
			keysOn(entry, platform).map((keys) => normalizeShortcut(keys, platform)),
		);
		for (const scope of entry.when)
			for (const chord of chords) {
				const slot = `${scope} ${chord}`;
				const found = bound.get(slot) ?? { scope, chord, ids: [] };
				found.ids.push(entry.id);
				bound.set(slot, found);
			}
	}
	return [...bound.values()].filter(({ ids }) => ids.length > 1);
};

export const boundIn = (
	scope: Scope,
	keys: string,
	platform: Platform,
	entries = registry,
) =>
	entriesIn(scope, entries).some((entry) =>
		keysOn(entry, platform).some(
			(own) =>
				normalizeShortcut(own, platform) === normalizeShortcut(keys, platform),
		),
	);
