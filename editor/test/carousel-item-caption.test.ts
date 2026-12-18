import { describe, expect, test } from "bun:test";
import "./dom";
import { NodeSelection, type EditorState } from "prosemirror-state";
import { undo } from "prosemirror-history";
import { blockMenuModel } from "../src/chrome/block-actions";
import { addCaption } from "../src/chrome/blocks";
import { captionsInPlace } from "../src/chrome/caption-target";
import { structuralKeys } from "../src/plugins/keys";
import { body } from "./carousel-fixture";
import {
	alone,
	CAPTIONED,
	items,
	opened,
	PICTURES,
} from "./carousel-caption-fixture";

const rows = (state: EditorState, pos: number) =>
	blockMenuModel(state, { kind: "block", pos })
		.groups.flat()
		.map(({ id }) => id);

const run = (state: EditorState, pos: number) => {
	let next = state;
	const done = addCaption(pos)(state, (tr) => (next = state.apply(tr)));
	return { done, next };
};

describe("Add caption on a carousel picture", () => {
	test("the row shows for a captionless carousel or gallery picture", () => {
		const { state } = opened();
		const [first, captioned, video] = items(state.doc, "carousel");
		const [cell] = items(state.doc, "gallery");
		expect(rows(state, first!)).toContain("block.addCaption");
		expect(rows(state, video!)).toContain("block.addCaption");
		expect(rows(state, captioned!)).not.toContain("block.addCaption");
		expect(rows(state, cell!)).toContain("block.addCaption");
		expect(rows(state, alone(state.doc))).toContain("block.addCaption");
		expect(captionsInPlace(state.doc, cell!)).toBe(false);
	});

	test("it puts the caret on an empty caption line and writes nothing yet", () => {
		const { baseline, state } = opened();
		const [first] = items(state.doc, "carousel");
		const { done, next } = run(state, first!);
		expect(done).toBe(true);
		const { $from } = next.selection;
		expect($from.parent.type.name).toBe("paragraph");
		expect($from.parent.content.size).toBe(0);
		expect($from.node(-1)).toBe(next.doc.nodeAt(first!)!);
		expect($from.node(-2).type.name).toBe("carousel");
		expect(body(next, baseline)).toBe(PICTURES);
	});

	test("typing writes the caption inside the picture and keeps its layout", () => {
		const { baseline, state } = opened();
		const [first] = items(state.doc, "carousel");
		const typed = run(state, first!).next;
		const next = typed.apply(typed.tr.insertText("Caption"));
		expect(body(next, baseline)).toBe(CAPTIONED);
	});

	test("a video in a carousel takes a caption the same way", () => {
		const { baseline, state } = opened();
		const [, , video] = items(state.doc, "carousel");
		const typed = run(state, video!).next;
		const next = typed.apply(typed.tr.insertText("Clip"));
		expect(body(next, baseline)).toBe(
			PICTURES.replace(
				'\t<Video src="https://example.org/clip.mp4" />',
				'\t<Video src="https://example.org/clip.mp4">\n\t\tClip\n\t</Video>',
			),
		);
	});

	test("one undo returns the exact bytes", () => {
		const { baseline, state } = opened();
		const [first] = items(state.doc, "carousel");
		const typed = run(state, first!).next;
		const next = typed.apply(typed.tr.insertText("Caption"));
		let restored = next;
		undo(next, (tr) => (restored = next.apply(tr)));
		expect(body(restored, baseline)).toBe(PICTURES);
		expect(restored.doc.nodeAt(first!)!.childCount).toBe(0);
	});

	test("a gallery picture or a captioned picture gets no caret", () => {
		const { state } = opened();
		const [, captioned] = items(state.doc, "carousel");
		const [cell] = items(state.doc, "gallery");
		expect(run(state, cell!).done).toBe(false);
		expect(run(state, captioned!).done).toBe(false);
	});

	test("Enter at the caption's end opens a paragraph after the carousel", () => {
		const { baseline, state } = opened();
		const [first] = items(state.doc, "carousel");
		const typed = run(state, first!).next;
		const captioned = typed.apply(typed.tr.insertText("Caption"));
		let next = captioned;
		const handled = structuralKeys.Enter!(
			captioned,
			(tr) => (next = captioned.apply(tr)),
		);
		expect(handled).toBe(true);
		const { $from } = next.selection;
		expect($from.depth).toBe(1);
		expect($from.parent.content.size).toBe(0);
		expect(next.doc.child($from.index(0) - 1).type.name).toBe("carousel");
		expect(body(next, baseline)).toBe(CAPTIONED);
	});

	test("a caption line left empty is reused, not doubled", () => {
		const { baseline, state } = opened();
		const [first] = items(state.doc, "carousel");
		const blank = run(state, first!).next;
		const away = blank.apply(
			blank.tr.setSelection(NodeSelection.create(blank.doc, first!)),
		);
		expect(rows(away, first!)).toContain("block.addCaption");
		const again = run(away, first!);
		expect(again.done).toBe(true);
		expect(again.next.doc.eq(away.doc)).toBe(true);
		expect(again.next.selection.$from.node(-1)).toBe(away.doc.nodeAt(first!)!);
		expect(body(again.next, baseline)).toBe(PICTURES);
	});

	test("selecting the picture again leaves the caption alone", () => {
		const { state } = opened();
		const [first] = items(state.doc, "carousel");
		const typed = run(state, first!).next;
		const next = typed.apply(
			typed.tr.setSelection(NodeSelection.create(typed.doc, first!)),
		);
		expect(next.doc.nodeAt(first!)!.childCount).toBe(1);
	});
});
