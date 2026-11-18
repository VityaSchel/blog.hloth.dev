import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { keymap } from "prosemirror-keymap";
import { structuralKeys } from "../src/plugins/keys";
import { selectionGuard } from "../src/plugins/selection-guard";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import { docOf, textPos } from "./doc-fixture";

const SOURCE = "Alpha.\n\nBeta.\n\nGamma.\n\n- one\n- two";
const IMAGE = '<Image src="x.avif" alt="">\n\tCaption\n</Image>';

const mount = (state: EditorState) =>
	new EditorView(document.createElement("div"), {
		state: state.reconfigure({
			plugins: [selectionGuard(), keymap(structuralKeys)],
		}),
	});

const atCaret = (source: string, text: string, offset: number) => {
	const doc = docOf(source);
	const at = textPos(doc, text) + offset;
	return mount(
		EditorState.create({ doc, selection: TextSelection.create(doc, at) }),
	);
};

const atBlocks = (
	source: string,
	first: string,
	last = first,
	headFirst = false,
) => {
	const doc = docOf(source);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	return mount(
		EditorState.create({
			doc,
			selection: BlockSelection.create(doc, range, headFirst),
		}),
	);
};

const escape = (view: EditorView) => {
	const event = new KeyboardEvent("keydown", {
		key: "Escape",
		cancelable: true,
	});
	return Boolean(
		view.someProp("handleKeyDown", (handle) => handle(view, event)),
	);
};

const caretIn = (view: EditorView) => {
	const { selection } = view.state;
	expect(selection).toBeInstanceOf(TextSelection);
	expect(selection.empty).toBe(true);
	return {
		text: selection.$head.parent.textContent,
		offset: selection.$head.parentOffset,
	};
};

describe("block mode · Escape returns to typing", () => {
	test("Esc, Esc puts the caret back where it was", () => {
		const view = atCaret(SOURCE, "Beta", 2);
		expect(escape(view)).toBe(true);
		expect(view.state.selection).toBeInstanceOf(BlockSelection);
		expect(escape(view)).toBe(true);
		expect(caretIn(view)).toEqual({ text: "Beta.", offset: 2 });
	});

	test("the remembered caret is mapped through changes made in block mode", () => {
		const view = atCaret(SOURCE, "Gamma", 2);
		escape(view);
		view.dispatch(
			view.state.tr.insertText("Q", textPos(view.state.doc, "Alpha")),
		);
		expect(view.state.selection).toBeInstanceOf(BlockSelection);
		escape(view);
		expect(caretIn(view)).toEqual({ text: "Gamma.", offset: 2 });
		expect(view.state.doc.firstChild?.textContent).toBe("QAlpha.");
	});

	test("block mode entered by a grip click goes to the end of the block", () => {
		const view = atBlocks(SOURCE, "Beta");
		escape(view);
		expect(caretIn(view)).toEqual({ text: "Beta.", offset: 5 });
	});

	test("a range whose head is last goes to the end of the head block", () => {
		const view = atBlocks(SOURCE, "Alpha", "Gamma");
		escape(view);
		expect(caretIn(view)).toEqual({ text: "Gamma.", offset: 6 });
	});

	test("a range whose head is first goes to the end of the head block", () => {
		const view = atBlocks(SOURCE, "Alpha", "Gamma", true);
		escape(view);
		expect(caretIn(view)).toEqual({ text: "Alpha.", offset: 6 });
	});

	test("a component head goes to the start of the next textblock, adding nothing", () => {
		const view = atBlocks(`Text.\n\n${IMAGE}\n\nAfter.`, "Caption");
		const blocks = view.state.doc.childCount;
		escape(view);
		expect(caretIn(view)).toEqual({ text: "After.", offset: 0 });
		expect(view.state.doc.childCount).toBe(blocks);
	});

	test("a last component head goes to the end of the previous textblock, adding nothing", () => {
		const view = atBlocks(`Text.\n\n${IMAGE}`, "Caption");
		const blocks = view.state.doc.childCount;
		escape(view);
		expect(caretIn(view)).toEqual({ text: "Text.", offset: 5 });
		expect(view.state.doc.childCount).toBe(blocks);
	});
});
