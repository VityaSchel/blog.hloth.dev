import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { keymap } from "prosemirror-keymap";
import { structuralKeys } from "../src/plugins/keys";
import { selectionGuard } from "../src/plugins/selection-guard";
import { chromeRequests, pendingRequest } from "../src/plugins/chrome";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import { typeInBlocks } from "../src/plugins/block-selection-typing";
import {
	onBlockFeedback,
	type BlockFeedback,
} from "../src/chrome/block-feedback";
import { docOf, markdownOf, textPos } from "./doc-fixture";

const SOURCE = "Alpha.\n\nBeta.\n\nGamma.";
const IMAGE = '<Image src="x.avif" alt="">\n\tCaption\n</Image>';

const mount = (state: EditorState) =>
	new EditorView(document.createElement("div"), {
		state: state.reconfigure({
			plugins: [selectionGuard(), chromeRequests(), keymap(structuralKeys)],
		}),
	});

const atCaret = (text: string, offset: number, source = SOURCE) => {
	const doc = docOf(source);
	const selection = TextSelection.create(doc, textPos(doc, text) + offset);
	return mount(EditorState.create({ doc, selection }));
};

const atBlocks = (source: string, first: string, last = first) => {
	const doc = docOf(source);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	const selection = BlockSelection.create(doc, range);
	return mount(EditorState.create({ doc, selection }));
};

const press = (view: EditorView, key: string, init: KeyboardEventInit = {}) =>
	Boolean(
		view.someProp("handleKeyDown", (handle) =>
			handle(
				view,
				new KeyboardEvent("keydown", { key, cancelable: true, ...init }),
			),
		),
	);

const caret = (view: EditorView) => {
	const { $head, empty } = view.state.selection;
	expect(view.state.selection).toBeInstanceOf(TextSelection);
	expect(empty).toBe(true);
	return { text: $head.parent.textContent, offset: $head.parentOffset };
};

describe("block mode typing (chrome §4.5, K12, K29)", () => {
	test("Esc, Esc puts the caret back mid-word", () => {
		const view = atCaret("Beta", 2);
		press(view, "Escape");
		expect(view.state.selection).toBeInstanceOf(BlockSelection);
		press(view, "Escape");
		expect(caret(view)).toEqual({ text: "Beta.", offset: 2 });
	});

	test("Esc, then a types a at the old caret", () => {
		const view = atCaret("Beta", 2);
		press(view, "Escape");
		expect(press(view, "a")).toBe(true);
		expect(markdownOf(view.state.doc)).toBe("Alpha.\n\nBeata.\n\nGamma.");
		expect(caret(view)).toEqual({ text: "Beata.", offset: 3 });
	});

	test("block mode from a grip click types a at the end of the block", () => {
		const view = atBlocks(SOURCE, "Beta");
		expect(typeInBlocks(view, "a")).toBe("typed");
		expect(markdownOf(view.state.doc)).toBe("Alpha.\n\nBeta.a\n\nGamma.");
	});

	test("a grip-selected image goes to the start of the next textblock on Esc", () => {
		const view = atBlocks(`Text.\n\n${IMAGE}\n\nAfter.`, "Caption");
		const before = view.state.doc;
		press(view, "Escape");
		expect(caret(view)).toEqual({ text: "After.", offset: 0 });
		expect(view.state.doc.eq(before)).toBe(true);
	});

	test("a range plus a changes nothing and returns hint", () => {
		const view = atBlocks(SOURCE, "Alpha", "Beta");
		const seen: BlockFeedback[] = [];
		onBlockFeedback(view, (feedback) => seen.push(feedback));
		const before = view.state.doc;
		expect(typeInBlocks(view, "a")).toBe("hint");
		expect(view.state.doc.eq(before)).toBe(true);
		expect(view.state.selection).toBeInstanceOf(BlockSelection);
		expect(seen).toEqual([{ kind: "hint", pos: textPos(before, "Beta") - 1 }]);
	});

	test("a selected component swallows typing with the hint", () => {
		const view = atBlocks(`Text.\n\n${IMAGE}\n\nAfter.`, "Caption");
		const before = view.state.doc;
		expect(press(view, "x")).toBe(true);
		expect(view.state.doc.eq(before)).toBe(true);
		expect(typeInBlocks(view, "x")).toBe("hint");
	});

	test("/ and ? stay commands that ask for the insert palette", () => {
		for (const [key, request] of [
			["/", "insert-below"],
			["?", "insert-above"],
		] as const) {
			const view = atBlocks(SOURCE, "Beta");
			const before = view.state.doc;
			expect(press(view, key, { shiftKey: key === "?" })).toBe(true);
			expect(view.state.doc.eq(before)).toBe(true);
			expect(pendingRequest(view.state)).toBe(request);
			expect(view.state.selection).toBeInstanceOf(BlockSelection);
		}
	});

	test("a caret selection is not block mode, so typeInBlocks leaves it", () => {
		const view = atCaret("Beta", 1);
		expect(typeInBlocks(view, "a")).toBeNull();
	});
});
