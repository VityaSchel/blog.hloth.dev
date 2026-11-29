import {
	resolveShortcut,
	type Platform,
	type ResolvedShortcut,
} from "blog.hloth.dev-shared/src/shortcut-format";
import { keysOn, type CommandEntry } from "./types";
import { physicalCode } from "./key-codes";

export type KeyInput = Pick<
	KeyboardEvent,
	"key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey"
>;

const CODES: Record<string, string> = {
	"/": "Slash",
	"\\": "Backslash",
	"[": "BracketLeft",
	"]": "BracketRight",
	".": "Period",
	",": "Comma",
	";": "Semicolon",
	"'": "Quote",
	"`": "Backquote",
	"-": "Minus",
	"=": "Equal",
	" ": "Space",
};

const SHIFTED: Record<string, string> = {
	"/": "?",
	";": ":",
	".": ">",
	",": "<",
	"'": '"',
	"`": "~",
	"-": "_",
	"=": "+",
	"[": "{",
	"]": "}",
	"\\": "|",
};

export const codeOf = (key: string): string | undefined => {
	if (/^[a-z]$/.test(key)) return `Key${key.toUpperCase()}`;
	if (/^\d$/.test(key)) return `Digit${key}`;
	return CODES[key];
};

const physical = (shortcut: ResolvedShortcut) =>
	shortcut.meta || shortcut.ctrl || shortcut.alt;

const typedCharacter = ({ key, shift }: ResolvedShortcut) =>
	shift ? (SHIFTED[key] ?? key.toUpperCase()) : key;

export const matchesShortcut = (
	event: KeyInput,
	keys: string,
	platform: Platform,
) => {
	const shortcut = resolveShortcut(keys, platform);
	if (
		event.metaKey !== shortcut.meta ||
		event.ctrlKey !== shortcut.ctrl ||
		event.altKey !== shortcut.alt
	)
		return false;
	const printable = shortcut.key.length === 1;
	if (!physical(shortcut) && printable)
		return event.key === typedCharacter(shortcut);
	if (event.shiftKey !== shortcut.shift) return false;
	const code = printable ? codeOf(shortcut.key) : undefined;
	return code ? physicalCode(event) === code : event.key === shortcut.key;
};

export const entryFor = (
	event: KeyInput,
	entries: CommandEntry[],
	platform: Platform,
) =>
	entries.find((entry) =>
		keysOn(entry, platform).some((keys) =>
			matchesShortcut(event, keys, platform),
		),
	);
