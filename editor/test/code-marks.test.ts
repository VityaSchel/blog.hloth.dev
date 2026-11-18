import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { toggleMark } from "prosemirror-commands";
import { schema } from "../src/mdx-doc/schema";
import { editorInputRules } from "../src/plugins/input-rules";
import { setInlineStyle } from "../src/chrome/inline-styles";
import { codeOnly, inCodeBlock } from "../src/chrome/convert-steps";
import { caretState, run } from "./doc-fixture";
import { guardKey, keyEvent } from "./key-fixture";

const cmd = (name: string, init: KeyboardEventInit = {}) =>
	keyEvent(name, { metaKey: true, ...init });

const codeDoc = () =>
	schema.nodes.doc.create(
		null,
		schema.nodes.codeBlock.create(null, schema.text("const a = 1;")),
	);

const selected = (doc = codeDoc(), from = 2, to = 8) =>
	caretState(doc, from, to);

describe("code takes no inline formatting", () => {
	test("mark shortcuts are swallowed inside a code block", () => {
		const state = selected();
		expect(inCodeBlock(state.selection)).toBe(true);
		for (const event of [
			cmd("b"),
			cmd("i"),
			cmd("e"),
			cmd("k"),
			cmd("u"),
			cmd("x", { shiftKey: true }),
			cmd("h", { shiftKey: true }),
		])
			expect(guardKey(state, event).handled).toBe(true);
		expect(guardKey(state, cmd("c")).handled).toBe(false);
	});

	test("a code block refuses every mark", () => {
		const state = selected();
		expect(toggleMark(schema.marks.strong)(state)).toBe(false);
		expect(run(state, setInlineStyle("mark")).doc.eq(state.doc)).toBe(true);
	});

	test("bold around inline code never reaches inside it", () => {
		const doc = schema.nodes.doc.create(
			null,
			schema.nodes.paragraph.create(null, [
				schema.text("run "),
				schema.text("npm", [schema.marks.code.create()]),
				schema.text(" now"),
			]),
		);
		const bold = run(selected(doc, 1, 12), toggleMark(schema.marks.strong));
		const marks: string[] = [];
		bold.doc.descendants((node) => {
			if (node.isText)
				marks.push(node.marks.map((mark) => mark.type.name).join("+"));
		});
		expect(marks).toEqual(["strong", "code", "strong"]);
		expect(codeOnly(selected(doc, 5, 8))).toBe(true);
		expect(codeOnly(selected(doc, 1, 8))).toBe(false);
	});

	test("turning bold text into code drops the bold", () => {
		const doc = schema.nodes.doc.create(
			null,
			schema.nodes.paragraph.create(
				null,
				schema.text("loud", [schema.marks.strong.create()]),
			),
		);
		const coded = run(selected(doc, 1, 5), setInlineStyle("code"));
		expect(
			coded.doc
				.child(0)
				.child(0)
				.marks.map((mark) => mark.type.name),
		).toEqual(["code"]);
	});

	test("markdown mark shortcuts do not fire inside inline code", () => {
		const doc = schema.nodes.doc.create(
			null,
			schema.nodes.paragraph.create(
				null,
				schema.text("a **b*", [schema.marks.code.create()]),
			),
		);
		const view = new EditorView(document.body, {
			state: EditorState.create({
				doc,
				selection: TextSelection.create(doc, 7),
				plugins: [editorInputRules()],
			}),
		});
		const handled = view.someProp("handleTextInput", (handler) =>
			handler(view, 7, 7, "*", () => view.state.tr.insertText("*", 7, 7)),
		);
		view.destroy();
		expect(Boolean(handled)).toBe(false);
	});
});
