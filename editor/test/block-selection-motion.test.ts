import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, type Command } from "prosemirror-state";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import {
	anchorRange,
	extendSelection,
	extendTo,
	stepSelection,
} from "../src/plugins/block-selection-motion";
import {
	deleteBlockAt,
	duplicateBlockAt,
	moveBlock,
	selectBlockAt,
} from "../src/chrome/blocks";
import { docOf, markdownOf, run, textPos } from "./doc-fixture";

const SOURCE = "Alpha.\n\nBeta.\n\nGamma.\n\n- one\n- two\n- three";

const selected = (
	source: string,
	first: string,
	last = first,
	headFirst = false,
) => {
	const doc = docOf(source);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	return EditorState.create({
		doc,
		selection: BlockSelection.create(doc, range, headFirst),
	});
};

const texts = (state: EditorState) =>
	(state.selection as BlockSelection).blocks.map(({ node }) =>
		node.textContent.trim(),
	);

const markdown = (state: EditorState) => markdownOf(state.doc);

const apply = (state: EditorState, command: Command) => run(state, command);

const withSelection = (
	state: EditorState,
	next: ReturnType<typeof stepSelection>,
) => state.apply(state.tr.setSelection(next!));

describe("block selection motion", () => {
	test("Shift+arrows grow and shrink from the anchor block", () => {
		const start = selected(SOURCE, "Beta");
		const down = withSelection(
			start,
			extendSelection(start.selection as BlockSelection, 1),
		);
		expect(texts(down)).toEqual(["Beta.", "Gamma."]);
		const back = withSelection(
			down,
			extendSelection(down.selection as BlockSelection, -1),
		);
		expect(texts(back)).toEqual(["Beta."]);
		const up = withSelection(
			back,
			extendSelection(back.selection as BlockSelection, -1),
		);
		expect(texts(up)).toEqual(["Alpha.", "Beta."]);
		expect((up.selection as BlockSelection).headFirst).toBe(true);
	});

	test("extending past the last list item climbs to the list", () => {
		const start = selected(SOURCE, "three");
		const next = extendSelection(start.selection as BlockSelection, 1)!;
		const { doc } = start;
		expect(next.from).toBe(
			doc.child(0).nodeSize + doc.child(1).nodeSize + doc.child(2).nodeSize,
		);
		expect(start.doc.nodeAt(next.from)?.type.name).toBe("list");
	});

	test("plain arrows move a single block selection", () => {
		const start = selected(SOURCE, "Alpha", "Beta");
		const down = withSelection(
			start,
			stepSelection(start.selection as BlockSelection, 1),
		);
		expect(texts(down)).toEqual(["Gamma."]);
		const top = withSelection(
			start,
			stepSelection(start.selection as BlockSelection, -1),
		);
		expect(texts(top)).toEqual(["Alpha."]);
	});

	test("Shift+click extends from the anchor block in either direction", () => {
		const start = selected(SOURCE, "Beta");
		const anchor = anchorRange(start.selection)!;
		const two = textPos(start.doc, "two");
		const after = extendTo(start.selection, anchor, { from: two, to: two });
		expect(withSelection(start, after).selection.to).toBe(
			start.doc.content.size,
		);
		const before = extendTo(start.selection, anchor, { from: 0, to: 8 });
		expect(texts(withSelection(start, before))).toEqual(["Alpha.", "Beta."]);
	});
});

describe("handle menu commands on a block selection", () => {
	test("act on every selected block when the handle belongs to one of them", () => {
		const start = selected(SOURCE, "Alpha", "Beta");
		const beta = start.doc.child(0).nodeSize;
		const kept = apply(start, selectBlockAt(beta));
		expect(kept.selection.eq(start.selection)).toBe(true);
		expect(markdown(apply(start, deleteBlockAt(beta)))).toBe(
			"Gamma.\n\n- one\n- two\n- three",
		);
		expect(texts(apply(start, moveBlock(1, beta)))).toEqual([
			"Alpha.",
			"Beta.",
		]);
		expect(
			markdown(apply(start, moveBlock(1, beta))).startsWith("Gamma."),
		).toBe(true);
		expect(texts(apply(start, duplicateBlockAt(beta)))).toEqual([
			"Alpha.",
			"Beta.",
		]);
		const outside = apply(start, selectBlockAt(beta * 3));
		expect(outside.selection).not.toBeInstanceOf(BlockSelection);
	});
});
