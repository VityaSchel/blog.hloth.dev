import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import { dropPlacements } from "../src/chrome/drop-rules";
import { dropGroup, groupPlacements } from "../src/chrome/block-selection-drag";
import { docOf, markdownOf, textPos } from "./doc-fixture";

const SOURCE = "Alpha.\n\nBeta.\n\nGamma.\n\n- one\n- two";

const group = (first: string, last: string) => {
	const doc = docOf(SOURCE);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	return { state: EditorState.create({ doc }), range };
};

const blockTexts = (state: EditorState) =>
	(state.selection as BlockSelection).blocks.map(
		({ node }) => node.textContent,
	);

describe("dragging a block selection", () => {
	test("offers only gaps outside the selection", () => {
		const { state, range } = group("Beta", "Gamma");
		const placements = groupPlacements(
			state.doc,
			range,
			dropPlacements(state.doc, range.from),
		);
		const topLevel = placements
			.filter(
				(placement) =>
					placement.kind === "sibling" && placement.parent === null,
			)
			.map((placement) =>
				placement.kind === "sibling" ? placement.index : -1,
			);
		expect(topLevel).toEqual([0, 4]);
	});

	test("moves every selected block together and keeps them selected", () => {
		const { state, range } = group("Beta", "Gamma");
		const tr = dropGroup(state, range, {
			kind: "sibling",
			parent: null,
			index: 0,
		})!;
		const next = state.apply(tr);
		expect(markdownOf(next.doc)).toBe(
			"Beta.\n\nGamma.\n\nAlpha.\n\n- one\n- two",
		);
		expect(next.selection).toBeInstanceOf(BlockSelection);
		expect(blockTexts(next)).toEqual(["Beta.", "Gamma."]);
	});

	test("paragraphs dropped between list items split the list like a single drop", () => {
		const { state, range } = group("Alpha", "Beta");
		const list = textPos(state.doc, "one") - 3;
		const tr = dropGroup(state, range, {
			kind: "sibling",
			parent: list,
			index: 1,
		})!;
		const next = state.apply(tr);
		expect(markdownOf(next.doc)).toBe(
			"Gamma.\n\n- one\n\nAlpha.\n\nBeta.\n\n- two",
		);
		expect(blockTexts(next)).toEqual(["Alpha.", "Beta."]);
	});
});
