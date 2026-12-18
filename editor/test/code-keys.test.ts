import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { codeKeys } from "../src/commands/code-keys";
import { entriesIn, entryById, shownKeys } from "../src/commands/registry";
import { docOf } from "./doc-fixture";

const plugin = codeKeys("mac", entriesIn("text"));

const view = () => {
	const state = EditorState.create({ doc: docOf("hello world\n") });
	const host = document.createElement("div");
	document.body.append(host);
	return new EditorView(host, {
		state: state.apply(
			state.tr.setSelection(TextSelection.create(state.doc, 1, 6)),
		),
	});
};

const toolbar = (...disabled: boolean[]) => {
	const bar = document.createElement("div");
	bar.setAttribute("role", "toolbar");
	bar.setAttribute("aria-label", "Formatting");
	const buttons = disabled.map((off) => {
		const button = document.createElement("button");
		button.disabled = off;
		bar.append(button);
		return button;
	});
	document.body.append(bar);
	return buttons;
};

const press = (target: EditorView, init: KeyboardEventInit) =>
	plugin.props.handleKeyDown!.call(
		plugin,
		target,
		new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
	);

const russianT = { key: "е", code: "KeyT", ctrlKey: true, metaKey: true };

afterEach(() => document.body.replaceChildren());

describe("toolbar.focus", () => {
	test("is ⌃⌘T first and ⌥F10 second, in text", () => {
		expect(entryById("toolbar.focus")?.keys).toEqual(["Ctrl-Mod-t", "Alt-F10"]);
		expect(shownKeys("toolbar.focus")).toBe("Ctrl-Mod-t");
		expect(entryById("toolbar.focus")?.when).toEqual(["text"]);
	});

	test("⌃⌘T on the Russian layout focuses the first enabled toolbar button", () => {
		const editor = view();
		const [, first] = toolbar(true, false, false);
		expect(press(editor, russianT)).toBe(true);
		expect(document.activeElement).toBe(first);
	});

	test("⌥F10 focuses the toolbar too", () => {
		const editor = view();
		const [first] = toolbar(false);
		expect(press(editor, { key: "F10", code: "F10", altKey: true })).toBe(true);
		expect(document.activeElement).toBe(first);
	});

	test("with no toolbar the chord is not handled", () => {
		expect(press(view(), russianT)).toBe(false);
	});
});

describe("code keys", () => {
	test("match registry chords by event.code when event.key is another layout's", () => {
		const editor = view();
		expect(
			press(editor, { key: "У", code: "KeyE", metaKey: true, shiftKey: true }),
		).toBe(true);
		expect(editor.state.doc.firstChild?.type.name).toBe("codeBlock");
	});

	test("leave ⌥⌘E, ⌘Y and bare keys alone", () => {
		const editor = view();
		for (const init of [
			{ key: "´", code: "KeyE", metaKey: true, altKey: true },
			{ key: "y", code: "KeyY", metaKey: true },
			{ key: "Enter", code: "Enter", shiftKey: true },
		])
			expect(press(editor, init)).toBe(false);
		expect(editor.state.doc.firstChild?.type.name).toBe("paragraph");
	});
});
