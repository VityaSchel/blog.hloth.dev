import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { editorInputRules } from "../src/plugins/input-rules";
import {
	activeEmojiQuery,
	emojiTrigger,
	type EmojiQuery,
} from "../src/plugins/emoji-trigger";
import { filterEmoji } from "../src/chrome/palette";
import { attributeValue, type JsxAttribute } from "../src/mdx-doc/attributes";
import { typeText } from "./doc-fixture";

const paragraph = (...content: (string | Node)[]) =>
	schema.nodes.paragraph.create(
		null,
		content
			.filter(Boolean)
			.map((part) => (typeof part === "string" ? schema.text(part) : part)),
	);

const editor = (block: Node, offset?: number) => {
	const doc = schema.nodes.doc.create(null, block);
	const mounts: EmojiQuery[] = [];
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, 1 + (offset ?? block.content.size)),
		plugins: [
			emojiTrigger((_view, query) => {
				mounts.push(query);
				return { update: () => undefined, destroy: () => mounts.pop() };
			}),
			editorInputRules(),
		],
	});
	const view = new EditorView(document.createElement("div"), { state });
	return { view, mounts };
};

const press = (view: EditorView, key: string) => {
	const event = new KeyboardEvent("keydown", { key, cancelable: true });
	view.someProp("handleDOMEvents", (handlers) =>
		handlers.keydown?.call(view, view, event),
	);
	return event.defaultPrevented;
};

const backspace = (view: EditorView) => {
	const { from } = view.state.selection;
	view.dispatch(view.state.tr.delete(from - 1, from));
};

const emojiIcons = (view: EditorView) => {
	const icons: string[] = [];
	view.state.doc.descendants((node) => {
		if (node.type === schema.nodes.emoji)
			icons.push(
				attributeValue(node.attrs.attributes as JsxAttribute[], "icon") ?? "",
			);
	});
	return icons;
};

const opensAfter = (block: Node, offset?: number) => {
	const { view, mounts } = editor(block, offset);
	typeText(view, ":");
	const open = activeEmojiQuery(view.state) !== null && mounts.length === 1;
	view.destroy();
	return open;
};

describe("':' emoji picker trigger", () => {
	test("opens at the start of a textblock, after whitespace and after a hard break", () => {
		expect(opensAfter(paragraph())).toBe(true);
		expect(opensAfter(paragraph("see "))).toBe(true);
		expect(opensAfter(paragraph("tab\t"))).toBe(true);
		expect(opensAfter(paragraph("one", schema.nodes.hardBreak.create()))).toBe(
			true,
		);
		expect(opensAfter(schema.nodes.heading.create({ depth: 2 }))).toBe(true);
	});

	test("never opens inside a word, a time or code", () => {
		expect(opensAfter(paragraph("12"))).toBe(false);
		expect(opensAfter(paragraph("a"))).toBe(false);
		expect(opensAfter(paragraph("Note"))).toBe(false);
		expect(opensAfter(schema.nodes.codeBlock.create(null))).toBe(false);
		const coded = paragraph(schema.text("x ", [schema.marks.code.create()]));
		expect(opensAfter(coded)).toBe(false);
		const { view } = editor(paragraph("12"));
		typeText(view, ":30 and a:b");
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(view.state.doc.textContent).toBe("12:30 and a:b");
		view.destroy();
	});

	test("filters by the typed query and Enter inserts the Emoji, removing ':query'", () => {
		const { view, mounts } = editor(paragraph("so "));
		typeText(view, ":coo");
		expect(activeEmojiQuery(view.state)).toMatchObject({
			query: "coo",
			highlighted: "cool",
		});
		expect(filterEmoji("coo").map((entry) => entry.code)).toEqual(["cool"]);
		expect(press(view, "Enter")).toBe(true);
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(mounts).toHaveLength(0);
		expect(emojiIcons(view)).toEqual(["cool"]);
		expect(view.state.doc.textContent).toBe("so ");
		view.destroy();
	});

	test("arrow keys move the highlight through the grid", () => {
		const { view } = editor(paragraph());
		typeText(view, ":");
		const codes = filterEmoji("").map((entry) => entry.code);
		expect(activeEmojiQuery(view.state)?.highlighted).toBe(codes[0]);
		press(view, "ArrowRight");
		expect(activeEmojiQuery(view.state)?.highlighted).toBe(codes[1]);
		press(view, "ArrowDown");
		expect(activeEmojiQuery(view.state)?.highlighted).toBe(codes[8]);
		press(view, "Enter");
		expect(emojiIcons(view)).toEqual([codes[8]]);
		view.destroy();
	});

	test("Escape closes the picker and keeps the typed text", () => {
		const { view, mounts } = editor(paragraph("hi "));
		typeText(view, ":co");
		expect(press(view, "Escape")).toBe(true);
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(mounts).toHaveLength(0);
		typeText(view, "o");
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(view.state.doc.textContent).toBe("hi :coo");
		view.destroy();
	});

	test("a space after ':' with no match closes it", () => {
		const { view } = editor(paragraph());
		typeText(view, ": ");
		expect(activeEmojiQuery(view.state)).toBeNull();
		typeText(view, ":zz");
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(view.state.doc.textContent).toBe(": :zz");
		view.destroy();
	});

	test("Backspace removing the ':' closes it", () => {
		const { view, mounts } = editor(paragraph("go "));
		typeText(view, ":c");
		backspace(view);
		expect(activeEmojiQuery(view.state)).toMatchObject({ query: "" });
		backspace(view);
		expect(activeEmojiQuery(view.state)).toBeNull();
		expect(mounts).toHaveLength(0);
		typeText(view, "c");
		expect(activeEmojiQuery(view.state)).toBeNull();
		view.destroy();
	});

	test("Enter with nothing matching falls through to the editor", () => {
		const { view } = editor(paragraph());
		typeText(view, ":q");
		expect(activeEmojiQuery(view.state)).toMatchObject({ query: "q" });
		expect(press(view, "Enter")).toBe(false);
		view.destroy();
	});
});
