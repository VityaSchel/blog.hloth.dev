import {
	ariaShortcut,
	formatShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import { platform as detected } from "../../commands/platform";
import { registry } from "../../commands/registry";
import { keysOn, type CommandEntry, type Scope } from "../../commands/types";

export type ChordOptions = {
	scope?: Scope;
	all?: boolean;
	platform?: Platform;
	entries?: CommandEntry[];
};

export const commandEntry = (
	id: string | undefined,
	scope?: Scope,
	entries = registry,
) =>
	id === undefined
		? undefined
		: entries.find(
				(entry) =>
					entry.id === id &&
					(scope === undefined || entry.when.includes(scope)),
			);

export const chordKeys = (
	id: string | undefined,
	{
		scope,
		all = false,
		platform = detected,
		entries = registry,
	}: ChordOptions = {},
) => {
	const entry = commandEntry(id, scope, entries);
	if (!entry) return [];
	const keys = keysOn(entry, platform);
	return all ? keys : keys.slice(0, 1);
};

export const formatKeys = (keys: string, platform: Platform = detected) => {
	try {
		return formatShortcut(keys, platform);
	} catch {
		return keys;
	}
};

export const ariaKeyshortcuts = (
	id: string | undefined,
	{ platform = detected, ...options }: ChordOptions = {},
) => {
	const keys = chordKeys(id, { ...options, platform, all: true });
	return keys.length
		? keys.map((chord) => ariaShortcut(chord, platform)).join(" ")
		: undefined;
};
