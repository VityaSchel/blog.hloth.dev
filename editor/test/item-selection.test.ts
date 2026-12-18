import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection, Selection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { itemPositions } from "../src/media/carousel";
import {
	isItemSelection,
	ItemSelection,
	selectItems,
} from "../src/media/item-selection";
import { albums, POST, session } from "./album-items-fixture";
import { run, textPos } from "./doc-fixture";

const opened = () => {
	const { doc, state } = session(POST);
	const [carousel, gallery] = albums(doc);
	return { doc, state, carousel: carousel!, gallery: gallery! };
};

const picked = (state: EditorState, indices: number[]) => {
	const { carousel } = opened();
	const selection = selectItems(state.doc, carousel.pos, indices)!;
	return state.apply(state.tr.setSelection(selection));
};

describe("ItemSelection holds items of one album", () => {
	test("one index is a node selection, two or more an item selection", () => {
		const { doc, carousel } = opened();
		const one = selectItems(doc, carousel.pos, [1])!;
		expect(one).toBeInstanceOf(NodeSelection);
		expect(one.from).toBe(itemPositions(carousel)[1]);
		const two = selectItems(doc, carousel.pos, [2, 0, 2])!;
		expect(isItemSelection(two)).toBe(true);
		expect((two as ItemSelection).indices).toEqual([0, 2]);
		expect(two.visible).toBe(false);
		expect(selectItems(doc, carousel.pos, [])).toBeNull();
		expect(selectItems(doc, carousel.pos + 1, [0, 1])).toBeNull();
	});

	test("its content is the picked items only, in order", () => {
		const { state } = opened();
		const next = picked(state, [0, 2]);
		const slice = next.selection.content();
		expect(slice.content.childCount).toBe(2);
		expect(slice.content.child(0).attrs.attributes[1].value).toBe("one");
		expect(slice.content.child(1).attrs.attributes[1].value).toBe("three");
	});

	test("it maps through edits before it and drops deleted items", () => {
		const { state, carousel } = opened();
		const next = picked(state, [0, 1, 2]);
		const typed = next.apply(
			next.tr.insertText("Hey ", textPos(next.doc, "Intro")),
		);
		expect(isItemSelection(typed.selection)).toBe(true);
		expect((typed.selection as ItemSelection).indices).toEqual([0, 1, 2]);
		const at = itemPositions(carousel)[1] + 4;
		const item = next.doc.nodeAt(itemPositions(carousel)[1])!;
		const cut = typed.apply(typed.tr.delete(at, at + item.nodeSize));
		expect((cut.selection as ItemSelection).indices).toEqual([0, 1]);
	});

	test("it survives JSON and undo restores it", () => {
		const { doc, carousel } = opened();
		const state = EditorState.create({ doc, plugins: [history()] });
		const next = picked(state, [0, 2]);
		const json = next.selection.toJSON();
		expect(json.type).toBe("items");
		const back = Selection.fromJSON(next.doc, json);
		expect(back.eq(next.selection)).toBe(true);
		const removed = next.apply(next.tr.deleteSelection());
		expect(removed.doc.nodeAt(carousel.pos)!.childCount).toBe(1);
		const restored = run(removed, undo);
		expect(restored.doc.eq(next.doc)).toBe(true);
		expect(restored.selection.eq(next.selection)).toBe(true);
	});

	test("deleting every item removes the album, not the doc around it", () => {
		const { state, carousel } = opened();
		const next = picked(state, [0, 1, 2]);
		const removed = next.apply(next.tr.deleteSelection());
		expect(removed.doc.childCount).toBe(state.doc.childCount - 1);
		expect(removed.doc.nodeAt(carousel.pos)?.textContent).toBe("Middle.");
	});
});
