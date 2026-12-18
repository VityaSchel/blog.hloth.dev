import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { registry } from "../src/commands/registry";
import {
	shouldSwallow,
	swallowGuard,
	swallowedKeys,
} from "../src/commands/swallow";
import { docOf } from "./doc-fixture";

const field = () => {
	const input = document.createElement("input");
	document.body.append(input);
	return input;
};

const chord = (
	target: EventTarget | null,
	init: KeyboardEventInit & { key: string; code: string },
) => ({
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	target,
	...init,
});

const keys = swallowedKeys(registry, "mac");

describe("the host swallows registry chords", () => {
	test("⇧⌘X is swallowed in a field, on a button and in the document", () => {
		const button = document.createElement("button");
		for (const target of [field(), button, document.body])
			expect(
				shouldSwallow(
					chord(target, {
						key: "x",
						code: "KeyX",
						metaKey: true,
						shiftKey: true,
					}),
					keys,
					"mac",
				),
			).toBe(true);
	});

	test("⇧⌘X with the Russian layout is still swallowed", () => {
		expect(
			shouldSwallow(
				chord(field(), {
					key: "Ч",
					code: "KeyX",
					metaKey: true,
					shiftKey: true,
				}),
				keys,
				"mac",
			),
		).toBe(true);
	});

	test("⌘B, ⇧⌘E and ⌥⌘2 are swallowed in a field", () => {
		for (const init of [
			{ key: "b", code: "KeyB", metaKey: true },
			{ key: "e", code: "KeyE", metaKey: true, shiftKey: true },
			{ key: "™", code: "Digit2", metaKey: true, altKey: true },
		])
			expect(shouldSwallow(chord(field(), init), keys, "mac")).toBe(true);
	});

	test("native editing keys pass in fields", () => {
		for (const init of [
			{ key: "z", code: "KeyZ", metaKey: true },
			{ key: "z", code: "KeyZ", metaKey: true, shiftKey: true },
			{ key: "a", code: "KeyA", metaKey: true },
			{ key: "c", code: "KeyC", metaKey: true },
			{ key: "x", code: "KeyX", metaKey: true },
			{ key: "v", code: "KeyV", metaKey: true },
			{ key: "Tab", code: "Tab" },
			{ key: "Escape", code: "Escape" },
			{ key: "ArrowLeft", code: "ArrowLeft", shiftKey: true },
		])
			expect(shouldSwallow(chord(field(), init), keys, "mac")).toBe(false);
	});

	test("⌘Y is left to Firefox on macOS", () => {
		expect(
			shouldSwallow(
				chord(field(), { key: "y", code: "KeyY", metaKey: true }),
				keys,
				"mac",
			),
		).toBe(false);
	});

	test("bare keys and soft break are never swallowed", () => {
		expect(keys.every((own) => /Mod|Ctrl|Alt/.test(own))).toBe(true);
		expect(
			shouldSwallow(
				chord(field(), { key: "Enter", code: "Enter", shiftKey: true }),
				keys,
				"mac",
			),
		).toBe(false);
	});

	test("⌘← and ⌘[ are swallowed outside text only", () => {
		const button = document.createElement("button");
		const back = { key: "ArrowLeft", code: "ArrowLeft", metaKey: true };
		const bracket = { key: "[", code: "BracketLeft", metaKey: true };
		expect(shouldSwallow(chord(button, back), keys, "mac")).toBe(true);
		expect(shouldSwallow(chord(button, bracket), keys, "mac")).toBe(true);
		expect(shouldSwallow(chord(field(), back), keys, "mac")).toBe(false);
		const editable = document.createElement("div");
		editable.contentEditable = "true";
		expect(shouldSwallow(chord(editable, back), keys, "mac")).toBe(false);
	});
});

describe("the swallow guard plugin", () => {
	test("prevents ⇧⌘X in a field while the view lives, and stops after destroy", () => {
		const platform = "mac" as const;
		const view = new EditorView(document.createElement("div"), {
			state: EditorState.create({
				doc: docOf("hello\n"),
				plugins: [swallowGuard(registry, platform)],
			}),
		});
		const input = field();
		const fire = () => {
			const event = new KeyboardEvent("keydown", {
				key: "x",
				code: "KeyX",
				metaKey: true,
				shiftKey: true,
				bubbles: true,
				cancelable: true,
			});
			input.dispatchEvent(event);
			return event.defaultPrevented;
		};
		expect(fire()).toBe(true);
		view.destroy();
		expect(fire()).toBe(false);
	});
});
