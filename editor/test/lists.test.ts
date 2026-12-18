import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { structuralKeys } from "../src/plugins/keys";
import { tightLists } from "../src/plugins/tight-lists";
import { docOf, find } from "./doc-fixture";

const mount = (source: string) => {
	const state = EditorState.create({
		doc: docOf(source),
		plugins: [tightLists()],
	});
	return new EditorView(document.createElement("div"), { state });
};

const shape = (view: EditorView) =>
	Array.from(view.dom.querySelectorAll("li")).map((item) =>
		Array.from(item.children)
			.map((child) => child.tagName.toLowerCase())
			.join("+"),
	);

const caretAt = (view: EditorView, text: string) => {
	const at =
		find(
			view.state.doc,
			(node) => node.isTextblock && node.textContent === text,
		) + 1;
	view.dispatch(
		view.state.tr.setSelection(TextSelection.create(view.state.doc, at)),
	);
};

describe("tight list items render like the page", () => {
	test("tight items hold their text without a paragraph box", () => {
		const view = mount("- Fruit\n  - Apple\n- Dairy\n");
		expect(shape(view)).toEqual(["span+ul", "span", "span"]);
		view.destroy();
	});

	test("loose items keep their paragraphs", () => {
		const view = mount("- a\n\n- b\n");
		expect(shape(view)).toEqual(["p", "p"]);
		view.destroy();
	});

	test("Tab and Shift-Tab keep the new sublist tight", () => {
		const view = mount("1. First item\n2. Second item\n");
		caretAt(view, "Second item");
		structuralKeys.Tab(view.state, view.dispatch, view);
		expect(shape(view)).toEqual(["span+ul", "span"]);
		caretAt(view, "Second item");
		structuralKeys["Shift-Tab"](view.state, view.dispatch, view);
		expect(shape(view)).toEqual(["span", "span"]);
		view.destroy();
	});
});
