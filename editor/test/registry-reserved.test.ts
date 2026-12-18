import { describe, expect, test } from "bun:test";
import { normalizeShortcut } from "blog.hloth.dev-shared/src/shortcut-format";
import keyset from "../../shared/test/fixtures/firefox-157-keys.json";
import {
	FIREFOX_OVERRIDES,
	reservedReason,
	type FirefoxKeyset,
} from "../src/commands/reserved";
import { registry } from "../src/commands/registry";
import { keysOn, type CommandEntry } from "../src/commands/types";
import { loadEntryFiles } from "./registry-files";

const table = keyset as FirefoxKeyset;

const chordOf = (id: string) => table.keys.find((key) => key.id === id)?.chord;

describe("the Firefox 157 key table", () => {
	test("is Firefox 157.0.1 on macOS", () => {
		expect(table.firefox).toBe("157.0.1");
		expect(table.platform).toBe("macos");
		expect(table.keys.length).toBeGreaterThan(100);
	});

	test.each([
		["devtools.netmonitor", "Mod-Alt-e"],
		["devtools.inspectorMac", "Mod-Shift-c"],
		["showAllHistoryKb", "Mod-y"],
		["key_switchTextDirection", "Mod-Shift-x"],
		["key_newNavigatorTab", "Mod-t"],
		["key_search2", "Mod-Alt-f"],
		["addBookmarkAsKb", "Mod-d"],
	])("binds %s to %s", (id, keys) => {
		expect(normalizeShortcut(chordOf(id)!, "mac")).toBe(
			normalizeShortcut(keys, "mac"),
		);
	});

	test("its reserved keys are the six decisions §4.1 lists, plus full-screen exit", () => {
		const reserved = new Set(
			table.keys
				.filter((key) => key.reserved && key.note !== "disabled until needed")
				.map((key) => normalizeShortcut(key.chord, "mac")),
		);
		expect([...reserved].sort()).toEqual(
			["Mod-n", "Mod-t", "Mod-w", "Mod-Shift-w", "Mod-q", "Mod-Shift-p"]
				.map((keys) => normalizeShortcut(keys, "mac"))
				.sort(),
		);
	});

	test("an override decisions allows is never a reserved key", () => {
		for (const key of table.keys)
			if (key.reserved)
				expect(FIREFOX_OVERRIDES.has(normalizeShortcut(key.chord, "mac"))).toBe(
					false,
				);
	});

	test("every override decisions allows is a chord Firefox binds", () => {
		const bound = new Set(
			table.keys.map((key) => normalizeShortcut(key.chord, "mac")),
		);
		for (const chord of FIREFOX_OVERRIDES) expect(bound.has(chord)).toBe(true);
	});
});

describe("no registry chord is reserved", () => {
	const blockedIn = (entries: CommandEntry[]) =>
		entries.flatMap((entry) =>
			keysOn(entry, "mac")
				.map((keys) => [entry.id, keys, reservedReason(keys, table)])
				.filter(([, , reason]) => reason),
		);

	test("every chord of every entry in the registry passes the reserved list", () => {
		expect(blockedIn(registry)).toEqual([]);
	});

	test("every chord in every file under commands/entries passes the reserved list", async () => {
		const files = await loadEntryFiles();
		expect(files.map(({ file }) => file)).toContain("text.ts");
		for (const { file, entries } of files)
			expect([file, blockedIn(entries)]).toEqual([file, []]);
	});

	test("a chord taken from Firefox in a new entries file is caught", () => {
		const entry: CommandEntry = {
			id: "blocks.bad",
			label: "Bad",
			keys: ["Mod-Alt-i"],
			when: ["blocks"],
			group: "Blocks",
		};
		expect(blockedIn([entry])).toEqual([
			["blocks.bad", "Mod-Alt-i", expect.stringMatching(/devtools/)],
		]);
	});

	test.each([
		"Ctrl-Mod-t",
		"Ctrl-Mod-j",
		"Shift-Ctrl-Mod-j",
		"Mod-Alt-f",
		"Mod-Alt-0",
		"Mod-Alt-1",
		"Mod-Alt-2",
		"Mod-Alt-3",
		"Mod-Alt-4",
		"Mod-Alt-5",
		"Mod-Alt-6",
		"Mod-Alt-ArrowUp",
		"Mod-Alt-ArrowDown",
		"Mod-Shift-e",
		"Mod-Shift-k",
		"Mod-/",
		"Mod-Alt-/",
		"Mod-\\",
		"Mod-Enter",
		"Mod-Shift-ArrowLeft",
		"Mod-Shift-7",
		"Mod-d",
		"Mod-Shift-x",
		"Alt-Tab",
		"Alt-F10",
	])("%s may be bound", (keys) => {
		expect(reservedReason(keys, table)).toBeNull();
	});

	test.each([
		["Ctrl-t", /without ⌘/],
		["Alt-t", /without ⌘/],
		["Alt-Shift-k", /without ⌘/],
		["Ctrl-Alt-Mod-t", /VoiceOver/],
		["Ctrl-Alt-t", /VoiceOver/],
		["Mod-Alt-e", /devtools.netmonitor/],
		["Mod-Shift-c", /devtools.inspectorMac/],
		["Mod-Alt-i", /devtools.toggleToolbox/],
		["Mod-y", /showAllHistoryKb/],
		["Mod-t", /reserves/],
		["Mod-Shift-p", /reserves/],
		["Mod-l", /focusURLBar/],
		["Mod-1", /key_selectTab1/],
		["Mod-0", /key_fullZoomReset/],
		["Mod-ArrowLeft", /goBackKb/],
		["Mod-Alt-ArrowRight", /tabbrowser/],
		["Mod-Shift-s", /key_screenshot/],
		["F7", /caretBrowsing/],
		["F12", /devtools/],
		["Ctrl-Mod-f", /reserves|macOS/],
		["Ctrl-Mod-Space", /macOS/],
		["Ctrl-F2", /macOS/],
	])("%s is refused", (keys, reason) => {
		expect(reservedReason(keys, table) ?? "").toMatch(reason);
	});
});
