import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { history, undo } from "prosemirror-history";
import { BlockSelection } from "../src/plugins/block-selection";
import {
	allBlocks,
	rangeAt,
	rangeBetween,
} from "../src/plugins/block-selection-range";
import { docOf, textPos } from "./doc-fixture";

const SOURCE = [
	"First paragraph.",
	"- one\n- two\n  - nested\n- three",
	"> quoted\n>\n> again",
	'<Callout icon="smarty">\n\tInside one.\n\n\tInside two.\n</Callout>',
	"Last paragraph.[^1]",
	"[^1]: The note.",
].join("\n\n");

export const sample = () => docOf(SOURCE);

const at = (doc: PmNode, text: string) => textPos(doc, text);

const labels = (doc: PmNode, range: { from: number; to: number } | null) => {
	if (!range) return null;
	const names: string[] = [];
	for (let pos = range.from; pos < range.to; ) {
		const node = doc.nodeAt(pos)!;
		names.push(`${node.type.name}:${node.textContent.slice(0, 12)}`);
		pos += node.nodeSize;
	}
	return names;
};

describe("block ranges", () => {
	test("a caret selects the block holding it at the handle level", () => {
		const doc = sample();
		expect(labels(doc, rangeAt(doc, at(doc, "First")))).toEqual([
			"paragraph:First paragr",
		]);
		expect(labels(doc, rangeAt(doc, at(doc, "two")))).toEqual([
			"listItem:twonested",
		]);
		expect(labels(doc, rangeAt(doc, at(doc, "nested")))).toEqual([
			"listItem:nested",
		]);
		expect(labels(doc, rangeAt(doc, at(doc, "again")))).toEqual([
			"paragraph:again",
		]);
		expect(labels(doc, rangeAt(doc, at(doc, "Inside two")))).toEqual([
			"paragraph:Inside two.",
		]);
	});

	test("two positions select the sibling blocks of their shared container", () => {
		const doc = sample();
		expect(
			labels(doc, rangeBetween(doc, at(doc, "one"), at(doc, "three"))),
		).toHaveLength(3);
		expect(
			labels(doc, rangeBetween(doc, at(doc, "one"), at(doc, "two"))),
		).toEqual(["listItem:one", "listItem:twonested"]);
		expect(
			labels(doc, rangeBetween(doc, at(doc, "First"), at(doc, "two"))),
		).toEqual(["paragraph:First paragr", "list:onetwonested"]);
		expect(
			labels(
				doc,
				rangeBetween(doc, at(doc, "Inside one"), at(doc, "Inside two")),
			),
		).toEqual(["paragraph:Inside one.", "paragraph:Inside two."]);
	});

	test("deleting every child of a wrapper removes the wrapper", () => {
		const doc = sample();
		const quote = rangeBetween(doc, at(doc, "quoted"), at(doc, "again"))!;
		expect(labels(doc, quote)).toEqual(["paragraph:quoted", "paragraph:again"]);
		const state = EditorState.create({
			doc,
			selection: BlockSelection.create(doc, quote),
		});
		const next = state.apply(state.tr.deleteSelection());
		expect(next.doc.child(2).type.name).toBe("callout");
		const items = rangeBetween(doc, at(doc, "one"), at(doc, "three"))!;
		const lists = EditorState.create({
			doc,
			selection: BlockSelection.create(doc, items),
		});
		const listless = lists.apply(lists.tr.deleteSelection());
		expect(listless.doc.child(1).type.name).toBe("blockquote");
	});

	test("the footnotes section is never part of a block range", () => {
		const doc = sample();
		expect(rangeAt(doc, at(doc, "The note"))).toBeNull();
		const toNote = rangeBetween(doc, at(doc, "Last"), at(doc, "The note"));
		expect(labels(doc, toNote)).toEqual(["paragraph:Last paragra"]);
		const all = allBlocks(doc)!;
		expect(labels(doc, all)?.at(-1)).toBe("paragraph:Last paragra");
		expect(doc.nodeAt(all.to)?.type.name).toBe("footnotes");
	});

	test("a caret in a table cell or an image caption selects the whole block", () => {
		const doc = docOf(
			'| a | b |\n| - | - |\n| c | d |\n\n<Image src="x.avif" alt="">\n\tCaption\n</Image>',
		);
		expect(labels(doc, rangeAt(doc, at(doc, "d")))?.[0]).toMatch(/^table/);
		expect(labels(doc, rangeAt(doc, at(doc, "Caption")))).toEqual([
			"image:Caption",
		]);
	});
});

describe("block selection", () => {
	test("maps through edits, keeps its direction and survives JSON", () => {
		const doc = sample();
		const range = rangeBetween(doc, at(doc, "one"), at(doc, "two"))!;
		const selection = BlockSelection.create(doc, range, true);
		expect(selection.headFirst).toBe(true);
		expect(selection.blocks).toHaveLength(2);
		const state = EditorState.create({ doc, selection });
		const tr = state.tr.insertText("Zero. ", 1);
		const mapped = tr.selection as BlockSelection;
		expect(mapped).toBeInstanceOf(BlockSelection);
		expect(mapped.from).toBe(range.from + 6);
		expect(mapped.headFirst).toBe(true);
		const json = mapped.toJSON();
		expect(json.type).toBe("block");
		const back = BlockSelection.fromJSON(tr.doc, json);
		expect(back.eq(mapped)).toBe(true);
		expect(mapped.visible).toBe(false);
	});

	test("deleting the selected blocks collapses it, undo restores it", () => {
		const doc = sample();
		const range = rangeBetween(doc, at(doc, "First"), at(doc, "two"))!;
		const state = EditorState.create({
			doc,
			selection: BlockSelection.create(doc, range),
			plugins: [history()],
		});
		const removed = state.apply(state.tr.deleteSelection());
		expect(removed.doc.firstChild?.type.name).toBe("blockquote");
		expect(removed.selection).toBeInstanceOf(TextSelection);
		let restored = removed;
		undo(removed, (tr) => (restored = removed.apply(tr)));
		expect(restored.doc.eq(doc)).toBe(true);
		expect(restored.selection).toBeInstanceOf(BlockSelection);
		expect(restored.selection.from).toBe(range.from);
		expect(restored.selection.to).toBe(range.to);
	});
});
