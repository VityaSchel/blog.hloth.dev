import { describe, expect, test } from "bun:test";
import "./dom";
import { shouldSwallow, swallowedKeys } from "../src/commands/swallow";
import type { CommandEntry } from "../src/commands/types";

const phaseD: CommandEntry[] = [
	["block.moveUp", "Mod-Shift-ArrowUp", "blocks"],
	["carousel.moveLeft", "Mod-Shift-ArrowLeft", "carousel-item"],
	["carousel.itemNext", "Mod-Alt-ArrowDown", "panel"],
	["source.indent", "Alt-Tab", "dialog"],
	["block.duplicate", "Mod-d", "blocks"],
].map(([id, keys, scope]) => ({
	id,
	label: id,
	keys: [keys],
	when: [scope as CommandEntry["when"][number]],
	group: "Blocks",
}));

const keys = swallowedKeys(phaseD, "mac");

const textarea = () => document.createElement("textarea");
const editable = () => {
	const element = document.createElement("div");
	element.contentEditable = "true";
	return element;
};

const press = (target: EventTarget, init: Partial<KeyboardEventInit>) => ({
	key: "",
	code: "",
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	target,
	...init,
});

const arrowChords = [
	{ key: "ArrowUp", code: "ArrowUp", metaKey: true, shiftKey: true },
	{ key: "ArrowLeft", code: "ArrowLeft", metaKey: true, shiftKey: true },
	{ key: "ArrowDown", code: "ArrowDown", metaKey: true, altKey: true },
	{ key: "Tab", code: "Tab", altKey: true },
];

describe("registry chords on native editing keys stay native in text", () => {
	test("⇧⌘↑, ⇧⌘←, ⌥⌘↓ and ⌥Tab pass in a textarea and in contenteditable", () => {
		for (const target of [textarea(), editable()])
			for (const init of arrowChords)
				expect(shouldSwallow(press(target, init), keys, "mac")).toBe(false);
	});

	test("the same chords are swallowed on a button, where they mean nothing natively", () => {
		const button = document.createElement("button");
		for (const init of arrowChords)
			expect(shouldSwallow(press(button, init), keys, "mac")).toBe(true);
	});

	test("⌘D is still swallowed in a textarea, so Firefox never opens a bookmark", () => {
		expect(
			shouldSwallow(
				press(textarea(), { key: "d", code: "KeyD", metaKey: true }),
				keys,
				"mac",
			),
		).toBe(true);
	});
});
