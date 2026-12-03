import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { GapCursor } from "prosemirror-gapcursor";
import { closeHistory, history, undo } from "prosemirror-history";
import { createParagraphNear } from "prosemirror-commands";
import { schema } from "../src/mdx-doc/schema";
import {
	carouselItemGuard,
	opensItemCaption,
} from "../src/plugins/carousel-item-guard";
import {
	carouselPos,
	galleryPos,
	load,
	THREE,
	THREE_GALLERY,
} from "./carousel-fixture";

const CAPTIONED =
	'<Carousel>\n\t<Image src={one} alt="a">\n\t\tCaption\n\t</Image>\n\t<Image src={one} alt="b" />\n</Carousel>\n';

const guarded = (body: string) => {
	const { state } = load(body);
	return EditorState.create({
		doc: state.doc,
		plugins: [history(), carouselItemGuard()],
	});
};

const firstItemInside = (state: EditorState) => carouselPos(state) + 2;

const applied = (
	state: EditorState,
	select: (state: EditorState) => EditorState["selection"],
) => state.applyTransaction(state.tr.setSelection(select(state))).state;

describe("carousel item guard", () => {
	test("a gap cursor inside an empty item becomes the carousel", () => {
		const state = guarded(THREE);
		const next = applied(
			state,
			(s) => new GapCursor(s.doc.resolve(firstItemInside(s))),
		);
		expect(next.selection).toBeInstanceOf(NodeSelection);
		expect((next.selection as NodeSelection).node.type.name).toBe("carousel");
	});

	test("a text selection at an item's own level becomes the carousel", () => {
		const state = guarded(THREE);
		const next = applied(state, (s) =>
			TextSelection.create(s.doc, firstItemInside(s)),
		);
		expect((next.selection as NodeSelection).node.type.name).toBe("carousel");
	});

	test("a caret in an existing caption stays", () => {
		const state = guarded(CAPTIONED);
		const at = firstItemInside(state) + 1;
		const next = applied(state, (s) => TextSelection.create(s.doc, at));
		expect(next.selection).toBeInstanceOf(TextSelection);
		expect(next.selection.$from.parent.textContent).toBe("Caption");
	});

	test("selecting an item stays an item", () => {
		const state = guarded(THREE);
		const at = carouselPos(state) + 1;
		const next = applied(state, (s) => NodeSelection.create(s.doc, at));
		expect((next.selection as NodeSelection).node.type.name).toBe("image");
	});

	test("no block is inserted into an empty item", () => {
		const state = guarded(THREE);
		const inside = firstItemInside(state);
		const tr = state.tr.insert(inside, schema.nodes.paragraph.create());
		expect(state.applyTransaction(tr).state.doc.eq(state.doc)).toBe(true);
	});

	test("Enter on a gap cursor inside an item changes nothing", () => {
		const state = guarded(THREE);
		const gap = EditorState.create({
			doc: state.doc,
			plugins: state.plugins,
			selection: new GapCursor(state.doc.resolve(firstItemInside(state))),
		});
		let next = gap;
		createParagraphNear(gap, (tr) => (next = gap.applyTransaction(tr).state));
		expect(next.doc.eq(state.doc)).toBe(true);
	});

	test("an existing caption is still edited, and undo brings a removed one back", () => {
		const state = guarded(CAPTIONED);
		const item = firstItemInside(state) - 1;
		const caption = state.doc.nodeAt(item)!.firstChild!;
		const typed = state.applyTransaction(
			state.tr.insertText("!", item + 1 + caption.nodeSize - 1),
		).state;
		expect(typed.doc.nodeAt(item)!.textContent).toBe("Caption!");
		const removed = typed.applyTransaction(
			closeHistory(typed.tr.delete(item + 1, item + 1 + caption.nodeSize)),
		).state;
		expect(removed.doc.nodeAt(item)!.childCount).toBe(0);
		let restored = removed;
		undo(removed, (tr) => (restored = removed.applyTransaction(tr).state));
		expect(restored.doc.nodeAt(item)!.textContent).toBe("Caption!");
	});
});

describe("the guard's one exception: Add caption on a carousel item", () => {
	const kept = (state: EditorState, tr: EditorState["tr"]) =>
		!state.applyTransaction(tr).state.doc.eq(state.doc);
	const blank = () => schema.nodes.paragraph.create();

	test("an empty caption line marked by Add caption gets in", () => {
		const state = guarded(THREE);
		const inside = firstItemInside(state);
		const tr = opensItemCaption(state.tr.insert(inside, blank()));
		expect(kept(state, tr)).toBe(true);
	});

	test("the same insert without the mark is still refused", () => {
		const state = guarded(THREE);
		const tr = state.tr.insert(firstItemInside(state), blank());
		expect(kept(state, tr)).toBe(false);
	});

	test("a marked line that carries text is refused", () => {
		const state = guarded(THREE);
		const line = schema.nodes.paragraph.create(null, schema.text("x"));
		const tr = opensItemCaption(state.tr.insert(firstItemInside(state), line));
		expect(kept(state, tr)).toBe(false);
	});

	test("a marked line in a gallery item is refused", () => {
		const state = guarded(THREE_GALLERY);
		const inside = galleryPos(state) + 2;
		const tr = opensItemCaption(state.tr.insert(inside, blank()));
		expect(kept(state, tr)).toBe(false);
	});

	test("a marked transaction that also merges items is refused", () => {
		const state = guarded(THREE);
		const inside = firstItemInside(state);
		const tr = opensItemCaption(state.tr.insert(inside, blank()));
		tr.delete(inside + 1, inside + 4);
		expect(tr.steps.length).toBe(2);
		expect(kept(state, tr)).toBe(false);
	});
});
