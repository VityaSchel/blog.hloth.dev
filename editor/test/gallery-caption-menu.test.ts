import { describe, expect, test } from "bun:test";
import { NodeSelection, type EditorState } from "prosemirror-state";
import { blockMenuModel } from "../src/chrome/block-actions";
import { addCaption } from "../src/chrome/blocks";
import { hotkeyMenuPos } from "../src/chrome/block-menu-run";
import { items } from "./carousel-caption-fixture";
import { opened } from "./gallery-caption-fixture";

describe("Add caption on a gallery picture", () => {
	const rows = (state: EditorState, pos: number) =>
		blockMenuModel(state, { kind: "block", pos })
			.groups.flat()
			.map(({ id }) => id);

	test("the row shows for a captionless gallery picture", () => {
		const { state } = opened();
		const [cell, tall, kept, video] = items(state.doc, "gallery");
		expect(rows(state, cell!)).toContain("block.addCaption");
		expect(rows(state, tall!)).toContain("block.addCaption");
		expect(rows(state, video!)).toContain("block.addCaption");
		expect(rows(state, kept!)).not.toContain("block.addCaption");
	});

	test("it never puts the caret into the grid", () => {
		const { state } = opened();
		const [cell] = items(state.doc, "gallery");
		expect(addCaption(cell!)(state)).toBe(false);
	});

	test("⌘/ on a selected picture opens the picture's menu, not the gallery's", () => {
		const { state } = opened();
		const [cell] = items(state.doc, "gallery");
		const gallery = state.doc.resolve(cell!).before();
		const picked = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, cell!)),
		);
		expect(hotkeyMenuPos(picked, gallery)).toBe(cell!);
		const whole = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, gallery)),
		);
		expect(hotkeyMenuPos(whole, gallery)).toBe(gallery);
	});
});
