import {
	normalizeShortcut,
	resolveShortcut,
} from "blog.hloth.dev-shared/src/shortcut-format";

export type FirefoxKey = {
	chord: string;
	id: string;
	command?: string;
	reserved: boolean;
	source: string;
	note?: string;
};

export type FirefoxKeyset = {
	firefox: string;
	platform: string;
	keys: FirefoxKey[];
};

const onMac = (keys: string) => normalizeShortcut(keys, "mac");

export const FIREFOX_OVERRIDES = new Set(
	[
		"Mod-z",
		"Mod-Shift-z",
		"Mod-a",
		"Mod-c",
		"Mod-x",
		"Mod-v",
		"Escape",
		"Backspace",
		"Delete",
		"Mod-d",
		"Mod-b",
		"Mod-i",
		"Mod-Shift-x",
		"Mod-e",
		"Mod-Shift-h",
		"Mod-k",
		"Mod-Alt-f",
		"Mod-s",
	].map(onMac),
);

const MACOS = new Set(["Ctrl-Mod-Space", "Ctrl-Mod-f", "Ctrl-F2"].map(onMac));

export const reservedReason = (
	keys: string,
	keyset: FirefoxKeyset,
): string | null => {
	const shortcut = resolveShortcut(keys, "mac");
	const chord = onMac(keys);
	if (shortcut.ctrl && shortcut.alt) return "⌃⌥ is the VoiceOver modifier";
	if (
		!shortcut.meta &&
		(shortcut.ctrl || shortcut.alt) &&
		shortcut.key.length === 1
	)
		return "⌃ or ⌥ without ⌘ types a character or edits text on macOS";
	if (MACOS.has(chord)) return "macOS system shortcut";
	const hits = keyset.keys.filter((key) => onMac(key.chord) === chord);
	if (hits.length === 0) return null;
	const reserved = hits.find((key) => key.reserved);
	if (reserved) return `Firefox reserves it (${reserved.id})`;
	return FIREFOX_OVERRIDES.has(chord)
		? null
		: `Firefox binds it (${hits.map((key) => key.id).join(", ")})`;
};
