import { describe, expect, test } from "bun:test";
import { normalizeShortcut } from "blog.hloth.dev-shared/src/shortcut-format";
import {
	boundIn,
	conflicts,
	entryById,
	keymapFor,
	registry,
	shownKeys,
} from "../src/commands/registry";
import {
	SCOPES,
	SHEET_GROUPS,
	keysOn,
	type CommandEntry,
} from "../src/commands/types";
import { loadAll } from "./registry-files";

const entry = (
	id: string,
	keys: string[],
	when: CommandEntry["when"],
): CommandEntry => ({
	id,
	label: id,
	keys,
	when,
	group: "Editing",
});

describe("registry conflicts per scope", () => {
	test("the scopes include block mode, upload cards, the Inspector panel, carousel items and the title", () => {
		for (const scope of [
			"text",
			"blocks",
			"cell-selection",
			"carousel-item",
			"carousel-list",
			"upload-card",
			"panel",
			"title",
			"component",
		])
			expect(SCOPES).toContain(scope as (typeof SCOPES)[number]);
		expect(SHEET_GROUPS).toContain("Uploads");
	});

	test.each(["mac", "other"] as const)(
		"every entries file has no duplicate chord within a scope (%s)",
		async (platform) => {
			expect(conflicts(await loadAll(), platform)).toEqual([]);
		},
	);

	test("every entries file is wired into the registry", async () => {
		const ids = new Set(registry.map(({ id }) => id));
		for (const { id } of await loadAll()) expect(ids.has(id)).toBe(true);
		expect(new Set(registry.map(({ id }) => id)).size).toBe(registry.length);
	});

	test("two carousel-item commands on ⇧⌘← conflict", () => {
		const found = conflicts(
			[
				entry("carousel.moveLeft", ["Mod-Shift-ArrowLeft"], ["carousel-item"]),
				entry("carousel.other", ["Shift-Mod-ArrowLeft"], ["carousel-item"]),
			],
			"mac",
		);
		expect(found).toEqual([
			{
				scope: "carousel-item",
				chord: "Shift-Meta-ArrowLeft",
				ids: ["carousel.moveLeft", "carousel.other"],
			},
		]);
	});

	test("cell-selection may reuse the block move chords; a second one in cell-selection conflicts", () => {
		const moves = [
			entry("block.moveUp", ["Mod-Shift-ArrowUp"], ["blocks"]),
			entry("table.moveRowUp", ["Mod-Shift-ArrowUp"], ["cell-selection"]),
		];
		expect(conflicts(moves, "mac")).toEqual([]);
		const twice = conflicts(
			[
				...moves,
				entry("table.other", ["Shift-Mod-ArrowUp"], ["cell-selection"]),
			],
			"mac",
		);
		expect(twice.map(({ scope, ids }) => [scope, ids])).toEqual([
			["cell-selection", ["table.moveRowUp", "table.other"]],
		]);
	});

	test("an entry listing one chord twice is not a conflict with itself", () => {
		expect(
			conflicts([entry("x", ["Mod-Alt-1", "Alt-Mod-1"], ["text"])], "mac"),
		).toEqual([]);
	});

	test("⇧⌘← / ⇧⌘→ are unbound in text, ⇧⌘↑ / ⇧⌘↓ unbound in text and cell", () => {
		for (const keys of ["Mod-Shift-ArrowLeft", "Mod-Shift-ArrowRight"])
			expect(boundIn("text", keys, "mac")).toBe(false);
		for (const keys of ["Mod-Shift-ArrowUp", "Mod-Shift-ArrowDown"]) {
			expect(boundIn("text", keys, "mac")).toBe(false);
			expect(boundIn("cell", keys, "mac")).toBe(false);
		}
	});
});

describe("registry entries", () => {
	test("every entry names a sheet group, a label and at least one chord", async () => {
		for (const item of await loadAll()) {
			expect(SHEET_GROUPS).toContain(item.group);
			expect(item.label.length).toBeGreaterThan(0);
			expect(item.keys.length).toBeGreaterThan(0);
			expect(item.when.length).toBeGreaterThan(0);
		}
	});

	test("styles carry the labels of the style list", () => {
		expect(entryById("style.codeBlock")?.label).toBe("Code block");
		expect(entryById("style.quote")?.label).toBe("Quote");
		expect(entryById("style.orderedList")?.label).toBe("Numbered list");
		expect(entryById("style.heading3")?.label).toBe("Heading 3");
	});

	test("the code block is ⇧⌘E, and ⌥⌘E is bound nowhere", () => {
		expect(shownKeys("style.codeBlock")).toBe("Mod-Shift-e");
		const devtools = normalizeShortcut("Mod-Alt-e", "mac");
		for (const item of registry)
			for (const keys of keysOn(item, "mac"))
				expect(normalizeShortcut(keys, "mac")).not.toBe(devtools);
	});

	test("Mod-y redoes only off macOS", () => {
		expect(Object.keys(keymapFor("text", "mac"))).not.toContain("Mod-y");
		expect(Object.keys(keymapFor("text", "other"))).toContain("Mod-y");
		expect(keymapFor("text", "mac")["Mod-Shift-z"]).toBe(
			entryById("history.redo")!.run!,
		);
	});

	test("the text keymap holds every text command that runs", () => {
		const keys = Object.keys(keymapFor("text", "mac"));
		for (const chord of [
			"Mod-b",
			"Mod-i",
			"Mod-Shift-x",
			"Mod-e",
			"Mod-Shift-h",
			"Mod-k",
			"Shift-Enter",
			"Mod-Alt-0",
			"Mod-Alt-6",
			"Mod-Shift-7",
			"Mod-Shift-8",
			"Mod-Shift-9",
			"Mod-Shift-e",
		])
			expect(keys).toContain(chord);
	});
});
