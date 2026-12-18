import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { editorPlugins } from "../src/setup";
import { keymap } from "prosemirror-keymap";
import { docOf, markdownOf } from "./doc-fixture";

const modIsMeta = () => {
	const probe = keymap({ "Mod-a": () => true });
	const event = new KeyboardEvent("keydown", { key: "a", metaKey: true });
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({ doc: docOf("a\n"), plugins: [probe] }),
	});
	const handled = Boolean(
		view.someProp("handleKeyDown", (f) => f(view, event)),
	);
	view.destroy();
	return handled;
};

const modifier = modIsMeta() ? { metaKey: true } : { ctrlKey: true };

const pressIn = (source: string, init: KeyboardEventInit) => {
	const doc = docOf(source);
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc,
			selection: TextSelection.create(doc, 2),
			plugins: editorPlugins(),
		}),
	});
	const event = new KeyboardEvent("keydown", { cancelable: true, ...init });
	const handled = Boolean(
		view.someProp("handleKeyDown", (f) => f(view, event)),
	);
	const markdown = markdownOf(view.state.doc);
	view.destroy();
	return { handled, markdown };
};

describe("the editor keymap comes from the registry", () => {
	test("⇧⌘E turns the paragraph into a code block", () => {
		const { handled, markdown } = pressIn("hello\n", {
			key: "e",
			code: "KeyE",
			keyCode: 69,
			shiftKey: true,
			...modifier,
		});
		expect(handled).toBe(true);
		expect(markdown).toBe("```\nhello\n```");
	});

	test("⌥⌘E does nothing", () => {
		const { handled, markdown } = pressIn("hello\n", {
			key: "´",
			code: "KeyE",
			keyCode: 69,
			altKey: true,
			...modifier,
		});
		expect(handled).toBe(false);
		expect(markdown).toBe("hello");
	});

	test("⇧⌘7, ⇧⌘8 and ⇧⌘9 make lists and a quote", () => {
		expect(
			pressIn("hello\n", {
				key: "&",
				code: "Digit7",
				keyCode: 55,
				shiftKey: true,
				...modifier,
			}).markdown,
		).toBe("1. hello");
		expect(
			pressIn("hello\n", {
				key: "*",
				code: "Digit8",
				keyCode: 56,
				shiftKey: true,
				...modifier,
			}).markdown,
		).toBe("- hello");
		expect(
			pressIn("hello\n", {
				key: "(",
				code: "Digit9",
				keyCode: 57,
				shiftKey: true,
				...modifier,
			}).markdown,
		).toBe("> hello");
	});

	test("⌥⌘2 still makes a heading", () => {
		expect(
			pressIn("hello\n", {
				key: "™",
				code: "Digit2",
				keyCode: 50,
				altKey: true,
				...modifier,
			}).markdown,
		).toBe("## hello");
	});
});
