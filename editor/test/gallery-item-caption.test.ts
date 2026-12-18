import { describe, expect, test } from "bun:test";
import { NodeSelection } from "prosemirror-state";
import { undo, undoDepth } from "prosemirror-history";
import { captionChange } from "../src/ui/content/item-caption";
import { captionText } from "../src/mdx-doc/caption-markdown";
import { body } from "./carousel-fixture";
import { items } from "./carousel-caption-fixture";
import { GRID, opened } from "./gallery-caption-fixture";

const CELL = '\t<Image src={one} alt="Cell" />';

const captioned = (index: number, value: string, source = GRID) => {
	const { baseline, state } = opened(source);
	const pos = items(state.doc, "gallery")[index]!;
	const tr = captionChange(state, pos, value);
	return { baseline, before: state, next: tr ? state.apply(tr) : state, pos };
};

describe("a gallery picture's caption from its settings", () => {
	test("a caption with a link goes inside the picture; only its lines change", () => {
		const { baseline, next } = captioned(
			0,
			"At [the market](https://example.org)",
		);
		expect(body(next, baseline)).toBe(
			GRID.replace(
				CELL,
				'\t<Image src={one} alt="Cell">\n\t\tAt [the market](https://example.org)\n\t</Image>',
			),
		);
	});

	test("a multi-line tag keeps its attribute layout", () => {
		const { baseline, next } = captioned(1, "**Tall** one");
		expect(body(next, baseline)).toBe(
			GRID.replace(
				"\t\tsrc={one}\n\t/>",
				"\t\tsrc={one}\n\t>\n\t\t**Tall** one\n\t</Image>",
			),
		);
	});

	test("a line break is a hard break, written as a backslash line", () => {
		const { baseline, next } = captioned(0, "one\ntwo");
		expect(body(next, baseline)).toBe(
			GRID.replace(
				CELL,
				'\t<Image src={one} alt="Cell">\n\t\tone\\\n\t\ttwo\n\t</Image>',
			),
		);
	});

	test("a video takes a caption the same way", () => {
		const { baseline, next } = captioned(3, "Clip");
		expect(body(next, baseline)).toBe(
			GRID.replace(
				'\t<Video src="https://example.org/clip.mp4" />',
				'\t<Video src="https://example.org/clip.mp4">\n\t\tClip\n\t</Video>',
			),
		);
	});

	test("an empty field removes the caption and writes <Image … /> back", () => {
		const { baseline, next } = captioned(2, "  \n ");
		expect(body(next, baseline)).toBe(
			GRID.replace('alt="Kept">Kept caption</Image>', 'alt="Kept" />'),
		);
		const added = captioned(0, "Typed");
		const cleared = added.next.apply(captionChange(added.next, added.pos, "")!);
		expect(body(cleared, added.baseline)).toBe(GRID);
	});

	test("the unchanged field writes nothing", () => {
		const { before, pos } = captioned(2, "");
		const shown = captionText(before.doc.nodeAt(pos)!.firstChild);
		expect(shown).toEqual({ value: "Kept caption", code: false });
		expect(captionChange(before, pos, shown.value)).toBeNull();
		expect(captionChange(before, pos, `${shown.value} \n`)).toBeNull();
	});

	test("the item guard lets the field fill an empty picture and keeps it selected", () => {
		const { state } = opened();
		const pos = items(state.doc, "gallery")[0]!;
		const picked = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, pos)),
		);
		const next = picked.apply(captionChange(picked, pos, "In")!);
		expect(next.doc.nodeAt(pos)!.textContent).toBe("In");
		expect(next.selection).toBeInstanceOf(NodeSelection);
		expect(next.selection.from).toBe(pos);
		const stray = picked.tr.insertText("x", pos + 1);
		expect(picked.apply(stray).doc.eq(picked.doc)).toBe(true);
	});

	test("one undo after a caption returns the exact bytes", () => {
		const { baseline, next, before } = captioned(0, "Typed");
		expect(undoDepth(next)).toBe(1);
		let restored = next;
		undo(next, (tr) => (restored = next.apply(tr)));
		expect(restored.doc.eq(before.doc)).toBe(true);
		expect(body(restored, baseline)).toBe(GRID);
	});
});
