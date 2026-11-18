import { describe, expect, test } from "bun:test";
import type { KeyInput } from "../src/commands/match";
import { isHistoryChord, menuKeyAction } from "../src/chrome/menu-keys";
import { blockMenuModel, type ActionId } from "../src/chrome/block-actions";
import { block, posOf, state, texted } from "./block-actions-fixture";

const key = (
	value: string,
	code: string,
	modifiers: Partial<KeyInput> = {},
): KeyInput => ({
	key: value,
	code,
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	...modifiers,
});

const groups = blockMenuModel(state, {
	kind: "block",
	pos: posOf(texted("paragraph", "A paragraph")),
}).groups;

const mapped = (input: KeyInput) =>
	menuKeyAction(input, groups, "mac")?.id ?? null;

describe("menu keys map each shown key to its row (chrome §5.3)", () => {
	const ROWS: [string, KeyInput, ActionId][] = [
		["⌘D", key("d", "KeyD", { metaKey: true }), "block.duplicate"],
		[
			"⇧⌘↑",
			key("ArrowUp", "ArrowUp", { metaKey: true, shiftKey: true }),
			"block.moveUp",
		],
		[
			"⇧⌘↓",
			key("ArrowDown", "ArrowDown", { metaKey: true, shiftKey: true }),
			"block.moveDown",
		],
		["⌫", key("Backspace", "Backspace"), "block.delete"],
		["⌦", key("Delete", "Delete"), "block.delete"],
		["/", key("/", "Slash"), "block.insertBelow"],
		["⇧/", key("?", "Slash", { shiftKey: true }), "block.insertAbove"],
		["Russian ⌘D", key("в", "KeyD", { metaKey: true }), "block.duplicate"],
		[
			"? on Digit7",
			key("?", "Digit7", { shiftKey: true }),
			"block.insertAbove",
		],
	];
	for (const [name, input, id] of ROWS)
		test(name, () => expect(mapped(input)).toBe(id));

	test("arrows, Enter, Escape and letters other than / stay with the menu", () => {
		for (const input of [
			key("ArrowDown", "ArrowDown"),
			key("ArrowUp", "ArrowUp"),
			key("Enter", "Enter"),
			key("Escape", "Escape"),
			key("d", "KeyD"),
			key("h", "KeyH"),
		])
			expect(mapped(input)).toBeNull();
	});

	test("a disabled row's key still maps, so the menu can explain it", () => {
		const first = blockMenuModel(state, { kind: "block", pos: 0 }).groups;
		const action = menuKeyAction(
			key("ArrowUp", "ArrowUp", { metaKey: true, shiftKey: true }),
			first,
			"mac",
		);
		expect(action).toMatchObject({ id: "block.moveUp", enabled: false });
	});

	test("a footnote menu has only Go to reference, so no key maps", () => {
		expect(block((node) => node.type.name === "footnoteDefinition")).toEqual([
			["block.goToReference"],
		]);
	});
});

describe("history chords are swallowed while the menu has focus", () => {
	test("⌘[ ⌘] ⌘← ⌘→", () => {
		expect(isHistoryChord(key("[", "BracketLeft", { metaKey: true }))).toBe(
			true,
		);
		expect(isHistoryChord(key("]", "BracketRight", { metaKey: true }))).toBe(
			true,
		);
		expect(
			isHistoryChord(key("ArrowLeft", "ArrowLeft", { metaKey: true })),
		).toBe(true);
		expect(
			isHistoryChord(key("ArrowRight", "ArrowRight", { metaKey: true })),
		).toBe(true);
		expect(isHistoryChord(key("ArrowLeft", "ArrowLeft"))).toBe(false);
	});
});
