import { describe, expect, test } from "bun:test";
import {
	formatShortcut,
	normalizeShortcut,
	parseShortcut,
	platformOf,
} from "blog.hloth.dev-shared/src/shortcut-format";

describe("shortcut-format on macOS", () => {
	test.each([
		["Mod-Shift-x", "⇧⌘X"],
		["Mod-Alt-2", "⌥⌘2"],
		["Alt-Mod-2", "⌥⌘2"],
		["Ctrl-Mod-t", "⌃⌘T"],
		["Shift-Ctrl-Mod-j", "⌃⇧⌘J"],
		["Ctrl-Alt-Shift-Mod-k", "⌃⌥⇧⌘K"],
		["Mod-Shift-e", "⇧⌘E"],
		["Mod-/", "⌘/"],
		["Mod-Alt-/", "⌥⌘/"],
		["Mod-\\", "⌘\\"],
		["Mod-Enter", "⌘↵"],
		["Mod-Shift-ArrowUp", "⇧⌘↑"],
		["Mod-Alt-ArrowDown", "⌥⌘↓"],
		["Shift-Mod-ArrowLeft", "⇧⌘←"],
		["Alt-F10", "⌥F10"],
		["Shift-F6", "⇧F6"],
		["Shift-/", "⇧/"],
		["Shift-Enter", "⇧↵"],
		["Shift-Tab", "⇧Tab"],
		["Backspace", "⌫"],
		["Delete", "⌦"],
		["Escape", "Esc"],
		["Space", "Space"],
		["Mod-Shift-7", "⇧⌘7"],
		["Cmd-b", "⌘B"],
	])("%s is %s", (keys, label) => {
		expect(formatShortcut(keys, "mac")).toBe(label);
	});

	test("the default platform is macOS", () => {
		expect(formatShortcut("Mod-Alt-0")).toBe("⌥⌘0");
	});
});

describe("shortcut-format elsewhere", () => {
	test.each([
		["Mod-Shift-x", "Ctrl+Shift+X"],
		["Mod-Alt-2", "Ctrl+Alt+2"],
		["Ctrl-Mod-t", "Ctrl+T"],
		["Mod-Enter", "Ctrl+Enter"],
		["Mod-Shift-ArrowUp", "Ctrl+Shift+↑"],
		["Alt-F10", "Alt+F10"],
		["Backspace", "Backspace"],
		["Escape", "Esc"],
		["Meta-k", "Super+K"],
	])("%s is %s", (keys, label) => {
		expect(formatShortcut(keys, "other")).toBe(label);
	});
});

describe("parsing and normalizing", () => {
	test("modifiers parse in any order and letters lowercase", () => {
		expect(parseShortcut("Shift-Mod-X")).toEqual({
			key: "x",
			mod: true,
			ctrl: false,
			alt: false,
			shift: true,
			meta: false,
		});
	});

	test("a trailing dash is the minus key", () => {
		expect(parseShortcut("Mod--").key).toBe("-");
		expect(formatShortcut("Mod--")).toBe("⌘-");
	});

	test("Space becomes a space character", () => {
		expect(parseShortcut("Ctrl-Mod-Space").key).toBe(" ");
	});

	test("unknown modifiers throw", () => {
		expect(() => parseShortcut("Hyper-x")).toThrow(/Hyper/);
	});

	test("normalizing resolves Mod per platform in Apple order", () => {
		expect(normalizeShortcut("Mod-Shift-Ctrl-j", "mac")).toBe(
			"Ctrl-Shift-Meta-j",
		);
		expect(normalizeShortcut("Mod-Shift-x", "other")).toBe("Ctrl-Shift-x");
		expect(normalizeShortcut("Alt-Mod-e", "mac")).toBe(
			normalizeShortcut("Mod-Alt-e", "mac"),
		);
	});

	test("platformOf reads navigator.platform", () => {
		expect(platformOf("MacIntel")).toBe("mac");
		expect(platformOf("iPad")).toBe("mac");
		expect(platformOf("Linux x86_64")).toBe("other");
		expect(platformOf("")).toBe("other");
	});
});
