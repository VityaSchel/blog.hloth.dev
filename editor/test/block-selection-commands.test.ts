import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection, type Command } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import {
	clearBlocks,
	deleteBlocks,
	duplicateBlocks,
	enterBlocks,
	indentBlocks,
	moveBlocks,
	selectAllBlocks,
	turnSelectedInto,
} from "../src/chrome/block-selection-commands";
import { styleByKey } from "../src/chrome/styles";
import { docOf, find, markdownOf, run, textPos } from "./doc-fixture";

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

describe("block selection commands", () => {
	test("Backspace removes every selected block in one step", () => {
		const next = apply(selected(SOURCE, "Alpha", "Gamma"), deleteBlocks);
		expect(markdown(next)).toBe("- one\n- two\n- three");
	});

	test("removing every block leaves one empty paragraph", () => {
		const start = selected(SOURCE, "Alpha");
		const all = apply(start, selectAllBlocks);
		expect(all.selection.to).toBe(all.doc.content.size);
		const next = apply(all, deleteBlocks);
		expect(next.doc.childCount).toBe(1);
		expect(next.doc.firstChild?.type.name).toBe("paragraph");
	});

	test("Escape clears to a caret, Enter edits the last block", () => {
		const start = selected(SOURCE, "Alpha", "Beta");
		const cleared = apply(start, clearBlocks);
		expect(cleared.selection.empty).toBe(true);
		expect(cleared.selection.$from.parent.textContent).toBe("Beta.");
		const entered = apply(start, enterBlocks);
		expect(entered.selection.$from.parent.textContent).toBe("Beta.");
		const image = selected(
			'Text.\n\n<Image src="x.avif" alt="">\n\tCaption\n</Image>',
			"Caption",
		);
		expect(apply(image, enterBlocks).selection).toBeInstanceOf(NodeSelection);
	});

	test("selected blocks move and duplicate as one group", () => {
		const start = selected(SOURCE, "Beta", "Gamma");
		const up = apply(start, moveBlocks(-1));
		expect(markdown(up).startsWith("Beta.\n\nGamma.\n\nAlpha.")).toBe(true);
		expect(texts(up)).toEqual(["Beta.", "Gamma."]);
		const down = apply(up, moveBlocks(1));
		expect(markdown(down)).toBe(markdown(start));
		const twice = apply(start, duplicateBlocks);
		expect(
			markdown(twice).startsWith("Alpha.\n\nBeta.\n\nGamma.\n\nBeta."),
		).toBe(true);
		expect(texts(twice)).toEqual(["Beta.", "Gamma."]);
	});

	test("Tab and Shift+Tab indent selected list items", () => {
		const start = selected(SOURCE, "two", "three");
		const sunk = apply(start, indentBlocks(1));
		expect(markdown(sunk).endsWith("- one\n  - two\n  - three")).toBe(true);
		expect(texts(sunk)).toEqual(["two", "three"]);
		const lifted = apply(sunk, indentBlocks(-1));
		expect(markdown(lifted)).toBe(markdown(start));
		const paragraphs = selected(SOURCE, "Alpha");
		expect(indentBlocks(1)(paragraphs, () => undefined)).toBe(true);
	});

	test("Turn into converts every selected block and keeps them selected", () => {
		const start = selected(SOURCE, "Alpha", "Gamma");
		const headings = apply(
			start,
			turnSelectedInto(styleByKey("heading2").command),
		);
		expect(
			markdown(headings).startsWith("## Alpha.\n\n## Beta.\n\n## Gamma."),
		).toBe(true);
		expect(texts(headings)).toEqual(["Alpha.", "Beta.", "Gamma."]);
		const listed = apply(
			start,
			turnSelectedInto(styleByKey("bulletList").command),
		);
		expect(markdown(listed).startsWith("- Alpha.\n- Beta.\n- Gamma.")).toBe(
			true,
		);
		expect(
			(listed.selection as BlockSelection).blocks.map(
				({ node }: { node: PmNode }) => node.type.name,
			),
		).toEqual(["listItem", "listItem", "listItem"]);
	});

	test("Turn into leaves lists and components alone in a mixed selection", () => {
		const source =
			'Alpha.\n\n- one\n- two\n\n<Callout icon="smarty">\n\tInside.\n</Callout>';
		const mixed = selected(source, "Alpha", "Inside");
		const headings = apply(
			mixed,
			turnSelectedInto(styleByKey("heading2").command),
		);
		expect(markdown(headings)).toBe(`## ${markdown(mixed)}`);
		expect(texts(headings)).toHaveLength(3);
		const doc = docOf(source);
		const at = find(doc, (node) => node.attrs.name === "Callout");
		const range = { from: at, to: at + doc.nodeAt(at)!.nodeSize };
		const callout = EditorState.create({
			doc,
			selection: BlockSelection.create(doc, range),
		});
		const turn = turnSelectedInto(styleByKey("heading2").command);
		expect(turn(callout, () => undefined)).toBe(false);
		const list = apply(selected(source, "one", "two"), turn);
		expect(markdown(list).startsWith("Alpha.\n\n## one\n\n## two")).toBe(true);
	});
});
