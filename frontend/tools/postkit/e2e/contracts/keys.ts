import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Page } from "@playwright/test";
import {
	formatShortcut,
	resolveShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import type { RegistryRow } from "../helpers/registry-dump";

const DUMP = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../helpers/registry-dump.ts",
);

const PUNCTUATION: Record<string, string> = {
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

let rows: RegistryRow[] | undefined;

export const registryRows = (): RegistryRow[] =>
	(rows ??= JSON.parse(
		execFileSync("bun", [DUMP], { encoding: "utf8", cwd: path.dirname(DUMP) }),
	) as RegistryRow[]);

export const registryEntry = (id: string) => {
	const row = registryRows().find((entry) => entry.id === id);
	if (!row) throw new Error(`keys: no registry entry "${id}"`);
	return row;
};

const PLATFORM: Platform = process.platform === "darwin" ? "mac" : "other";

const keysOf = (row: RegistryRow) =>
	PLATFORM === "mac" ? row.keys : [...row.keys, ...row.nonMacKeys];

const physicalKey = (key: string) => {
	if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
	if (/^\d$/.test(key)) return `Digit${key}`;
	return PUNCTUATION[key] ?? key;
};

export const playwrightChord = (keys: string) => {
	const shortcut = resolveShortcut(keys, PLATFORM);
	const held = shortcut.meta || shortcut.ctrl || shortcut.alt;
	const key =
		held || shortcut.key.length > 1 ? physicalKey(shortcut.key) : shortcut.key;
	return [
		shortcut.ctrl && "Control",
		shortcut.alt && "Alt",
		shortcut.shift && "Shift",
		shortcut.meta && "Meta",
		key,
	]
		.filter(Boolean)
		.join("+");
};

export const shownChord = (keys: string) => formatShortcut(keys, PLATFORM);

export const commandKeys = (id: string, index = 0) => {
	const keys = keysOf(registryEntry(id));
	if (!keys[index]) throw new Error(`keys: "${id}" has no chord ${index}`);
	return keys[index];
};

export const isRegistryId = (value: string) =>
	registryRows().some((entry) => entry.id === value);

declare global {
	interface Window {
		__contractKey?: KeyboardEvent | null;
		__contractKeyArmed?: boolean;
	}
}

const MODIFIERS = ["Meta", "Shift", "Alt", "Control"];

const armProbe = (page: Page) =>
	page.evaluate((modifiers) => {
		window.__contractKey = null;
		if (window.__contractKeyArmed) return;
		window.__contractKeyArmed = true;
		window.addEventListener(
			"keydown",
			(event: KeyboardEvent) => {
				if (!modifiers.includes(event.key)) window.__contractKey = event;
			},
			true,
		);
	}, MODIFIERS);

const lastKeyPrevented = (page: Page) =>
	page.evaluate(() => window.__contractKey?.defaultPrevented ?? null);

export type PressOptions = { index?: number; prevented?: boolean };

export const pressKeys = async (
	page: Page,
	keys: string,
	{ prevented = true }: Pick<PressOptions, "prevented"> = {},
) => {
	const chord = playwrightChord(keys);
	await armProbe(page);
	await page.keyboard.press(chord);
	if (prevented)
		expect(
			await lastKeyPrevented(page),
			`${keys} (${chord}) reached the browser: its keydown was not defaultPrevented`,
		).toBe(true);
	return chord;
};

export const press = (
	page: Page,
	id: string,
	{ index = 0, prevented = true }: PressOptions = {},
) => pressKeys(page, commandKeys(id, index), { prevented });

export const PASTE_STEP = "paste:";

export const pasteText = (page: Page, text: string) =>
	page.evaluate((value) => {
		const data = new DataTransfer();
		data.setData("text/plain", value);
		const event = new Event("paste", { bubbles: true, cancelable: true });
		Object.defineProperty(event, "clipboardData", { value: data });
		window.__postkit!.view.dom.dispatchEvent(event);
	}, text);

export const pressStep = (page: Page, step: string) =>
	step.startsWith(PASTE_STEP)
		? pasteText(page, step.slice(PASTE_STEP.length))
		: isRegistryId(step)
			? press(page, step)
			: page.keyboard.press(step);

export const lastClipboard = (page: Page) =>
	page.evaluate(() => {
		const debug = window.__postkit as
			{ lastClipboard?: () => Record<string, string> | null } | undefined;
		if (!debug?.lastClipboard)
			throw new Error("__postkit.lastClipboard() is not exposed by the editor");
		return debug.lastClipboard();
	});
