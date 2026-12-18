import { describe, expect, test } from "bun:test";
import { NodeSelection, type EditorState } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { itemPositions } from "../src/media/carousel";
import {
	isItemSelection,
	type ItemSelection,
} from "../src/media/item-selection";
import { nextPick, pickedItems } from "../src/media/item-pick";
import { structuralKeys } from "../src/plugins/keys";
import { entryById } from "../src/commands/registry";
import { albums, POST, saved, session } from "./album-items-fixture";
import { attempt, run } from "./doc-fixture";

const onItem = (index: number) => {
	const { doc, state, baseline } = session(POST);
	const [carousel, gallery] = albums(doc);
	const at = itemPositions(carousel!)[index]!;
	const next = state.apply(
		state.tr.setSelection(NodeSelection.create(doc, at)),
	);
	return { state: next, carousel: carousel!, gallery: gallery!, baseline };
};

const indices = (state: EditorState) => pickedItems(state)?.indices ?? [];

const press = (state: EditorState, chord: string) =>
	attempt(state, structuralKeys[chord]!);

const click = (
	state: EditorState,
	pos: number,
	shift = false,
	toggle = false,
) => {
	const next = nextPick(state, pos, { shift, toggle });
	return next ? state.apply(state.tr.setSelection(next)) : null;
};

describe("picking items with the pointer", () => {
	test("⇧-click picks the run from the anchor, ⌘-click adds and removes", () => {
		const { state, carousel } = onItem(0);
		const at = itemPositions(carousel);
		const range = click(state, at[2]!, true)!;
		expect(indices(range)).toEqual([0, 1, 2]);
		const fewer = click(range, at[1]!, false, true)!;
		expect(indices(fewer)).toEqual([0, 2]);
		const back = click(fewer, at[1]!, false, true)!;
		expect(indices(back)).toEqual([0, 1, 2]);
		const shorter = click(range, at[1]!, true)!;
		expect(indices(shorter)).toEqual([0, 1]);
	});

	test("⌘-click on the last picked item selects the album itself", () => {
		const { state, carousel } = onItem(1);
		const next = click(state, itemPositions(carousel)[1]!, false, true)!;
		expect(next.selection).toBeInstanceOf(NodeSelection);
		expect(next.selection.from).toBe(carousel.pos);
	});

	test("a modified click in another album starts over there", () => {
		const { state, gallery } = onItem(0);
		const at = itemPositions(gallery)[1]!;
		expect(click(state, at, true)).toBeNull();
		const toggled = click(state, at, false, true)!;
		expect(toggled.selection.from).toBe(at);
		expect(indices(toggled)).toEqual([1]);
	});
});

describe("item keys in the carousel-item scope", () => {
	test("⇧→ and ⇧← grow and shrink from the anchor and stop at the ends", () => {
		const { state } = onItem(1);
		const right = press(state, "Shift-ArrowRight");
		expect(right.handled).toBe(true);
		expect(indices(right.state)).toEqual([1, 2]);
		expect(indices(press(right.state, "Shift-ArrowRight").state)).toEqual([
			1, 2,
		]);
		const left = press(right.state, "Shift-ArrowLeft").state;
		expect(indices(left)).toEqual([1]);
		const further = press(left, "Shift-ArrowLeft").state;
		expect(indices(further)).toEqual([0, 1]);
		expect((further.selection as ItemSelection).headIndex).toBe(0);
	});

	test("← and → collapse a picked run to the item beside it", () => {
		const { state } = onItem(0);
		const run2 = press(state, "Shift-ArrowRight").state;
		const next = press(run2, "ArrowRight").state;
		expect(next.selection).toBeInstanceOf(NodeSelection);
		expect(indices(next)).toEqual([2]);
		const previous = press(run2, "ArrowLeft").state;
		expect(indices(previous)).toEqual([0]);
	});

	test("Esc on picked items selects the album; ⌘A picks every item", () => {
		const { state, carousel } = onItem(1);
		const all = press(state, "Mod-a").state;
		expect(indices(all)).toEqual([0, 1, 2]);
		const escaped = press(all, "Escape").state;
		expect(escaped.selection.from).toBe(carousel.pos);
		expect(isItemSelection(escaped.selection)).toBe(false);
	});

	test("⌫ removes every picked item in one step; ⌘Z restores the bytes", () => {
		const { state, carousel, baseline } = onItem(0);
		const withHistory = state.reconfigure({ plugins: [history()] });
		const two = press(withHistory, "Shift-ArrowRight").state;
		const removed = press(two, "Backspace").state;
		expect(removed.doc.nodeAt(carousel.pos)!.childCount).toBe(1);
		expect(saved(run(removed, undo).doc, baseline).source).toBe(POST);
		const all = press(press(withHistory, "Mod-a").state, "Delete").state;
		expect(all.doc.childCount).toBe(withHistory.doc.childCount - 1);
	});

	test("the new chords are registered in the carousel-item scope", () => {
		for (const [id, keys] of [
			["carousel.extendLeft", "Shift-ArrowLeft"],
			["carousel.extendRight", "Shift-ArrowRight"],
			["carousel.selectAll", "Mod-a"],
		] as const) {
			const entry = entryById(id)!;
			expect(entry.keys).toEqual([keys]);
			expect(entry.when).toEqual(["carousel-item"]);
		}
	});
});
