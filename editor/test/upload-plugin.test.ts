import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, redo, undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import {
	addPlaceholder,
	placeholderPosition,
	removePlaceholder,
	uploads,
} from "../src/plugins/upload";
import { placeUpload } from "../src/media/place";
import { paragraph } from "./doc-fixture";

const TEXTS = ["first", "anchor", "third", "fourth"];

const mount = () => {
	const doc = schema.nodes.doc.create(null, TEXTS.map(paragraph));
	const state = EditorState.create({ doc, plugins: [history(), uploads()] });
	return new EditorView(document.body, { state });
};

const run = (view: EditorView, command: typeof undo) =>
	command(view.state, view.dispatch);

const cards = (view: EditorView) =>
	view.dom.querySelectorAll(".postkit-upload").length;

const texts = (view: EditorView) =>
	view.state.doc.content.content.map((node) => node.textContent);

describe("upload card placeholders", () => {
	test("the card maps through edits above it", () => {
		const view = mount();
		const id = addPlaceholder(view, 7, "photo.png");
		view.dispatch(view.state.tr.insertText("AB", 1));
		expect(placeholderPosition(view.state, id)).toBe(9);
		removePlaceholder(view, id);
		expect(placeholderPosition(view.state, id)).toBeUndefined();
		expect(cards(view)).toBe(0);
		view.destroy();
	});

	test.each([
		["before", 7],
		["after", 15],
	])(
		"a card %s a deleted paragraph maps to the deletion point, and ⌘Z puts both back",
		(_, at) => {
			const view = mount();
			const id = addPlaceholder(view, at, "photo.png");
			const before = view.state.doc;
			view.dispatch(view.state.tr.delete(7, 15));
			expect(placeholderPosition(view.state, id)).toBe(7);
			expect(cards(view)).toBe(1);
			run(view, undo);
			expect(view.state.doc.eq(before)).toBe(true);
			expect(placeholderPosition(view.state, id)).toBe(at);
			run(view, redo);
			expect(placeholderPosition(view.state, id)).toBe(7);
			run(view, undo);
			expect(placeholderPosition(view.state, id)).toBe(at);
			view.destroy();
		},
	);

	test("a card inside a deleted range comes back between the same blocks", () => {
		const view = mount();
		const id = addPlaceholder(view, 15, "photo.png");
		view.dispatch(view.state.tr.delete(7, 22));
		expect(placeholderPosition(view.state, id)).toBe(7);
		run(view, undo);
		expect(placeholderPosition(view.state, id)).toBe(15);
		view.destroy();
	});

	test("an edit after the deletion carries a displaced card along", () => {
		const view = mount();
		const id = addPlaceholder(view, 7, "photo.png");
		view.dispatch(view.state.tr.delete(7, 15));
		view.dispatch(view.state.tr.insertText("xy", 1));
		expect(placeholderPosition(view.state, id)).toBe(9);
		run(view, undo);
		expect(placeholderPosition(view.state, id)).toBe(7);
		run(view, undo);
		expect(texts(view)).toEqual(TEXTS);
		expect(placeholderPosition(view.state, id)).toBe(7);
		view.destroy();
	});

	test("the upload keeps working after its anchor is deleted and lands at the deletion point", () => {
		const view = mount();
		const id = addPlaceholder(view, 7, "photo.png");
		view.dispatch(view.state.tr.delete(7, 15));
		const at = placeholderPosition(view.state, id)!;
		removePlaceholder(view, id);
		view.dispatch(
			placeUpload(view.state, at, { files: ["a.avif"], identifiers: ["a"] }),
		);
		const names = view.state.doc.content.content.map((node) => node.type.name);
		expect(names).toEqual(["paragraph", "image", "paragraph", "paragraph"]);
		expect(texts(view)).toEqual(["first", "", "third", "fourth"]);
		view.destroy();
	});
});
