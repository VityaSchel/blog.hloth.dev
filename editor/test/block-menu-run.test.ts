import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import {
	blockModeFor,
	lastBlockOf,
	menuTarget,
} from "../src/chrome/block-menu-run";
import { BlockSelection } from "../src/plugins/block-selection";
import { doc, named, posOf, texted } from "./block-actions-fixture";

const paragraph = posOf(texted("paragraph", "A paragraph"));
const another = posOf(texted("paragraph", "Another"));
const footnote = posOf(named("footnoteDefinition"));
const size = (pos: number) => doc.nodeAt(pos)!.nodeSize;

const caretIn = (pos: number, offset = 3) =>
	EditorState.create({
		doc,
		selection: TextSelection.create(doc, pos + offset),
	});

describe("block mode first (chrome §5.3)", () => {
	test("a grip open selects the target block and returns to its end", () => {
		const next = blockModeFor(caretIn(another), {
			kind: "block",
			pos: paragraph,
		});
		expect(next).toBeInstanceOf(BlockSelection);
		expect([next!.from, next!.to]).toEqual([
			paragraph,
			paragraph + size(paragraph),
		]);
		expect((next as BlockSelection).returnTo).toBeNull();
	});

	test("⌘/ from a caret in the block remembers the caret for the second Esc", () => {
		const next = blockModeFor(caretIn(paragraph), {
			kind: "block",
			pos: paragraph,
		}) as BlockSelection;
		expect(next.returnTo).toBe(paragraph + 3);
	});

	test("an open on the block mode that is already there keeps it", () => {
		const selection = BlockSelection.create(
			doc,
			{
				from: paragraph,
				to: paragraph + size(paragraph),
			},
			false,
			7,
		);
		const state = EditorState.create({ doc, selection });
		expect(blockModeFor(state, { kind: "block", pos: paragraph })).toBe(
			state.selection,
		);
	});

	test("a footnote definition stays in text: its menu only jumps", () => {
		expect(
			blockModeFor(caretIn(another), { kind: "block", pos: footnote }),
		).toBeNull();
	});
});

describe("menu target", () => {
	const range = BlockSelection.create(doc, {
		from: paragraph,
		to: another + size(another),
	});
	const selected = EditorState.create({ doc, selection: range });

	test("a grip inside a multi-block selection opens the range", () => {
		expect(menuTarget(selected, another)).toEqual({
			kind: "range",
			from: paragraph,
			to: another + size(another),
		});
	});

	test("a grip outside it opens that block", () => {
		const heading = posOf(named("heading"));
		expect(menuTarget(selected, heading)).toEqual({
			kind: "block",
			pos: heading,
		});
	});

	test("Insert below on a range inserts below its last block", () => {
		expect(lastBlockOf(selected, menuTarget(selected, paragraph))).toBe(
			another,
		);
	});
});
