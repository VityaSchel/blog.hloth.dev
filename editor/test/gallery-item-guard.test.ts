import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { GapCursor } from "prosemirror-gapcursor";
import { history, undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { galleryPos, load } from "./carousel-fixture";

const PLAIN =
	'<Gallery>\n\t<Image src={one} alt="a" />\n\t<Image src={one} alt="b" />\n</Gallery>\n';
const CAPTIONED =
	'<Gallery>\n\t<Image src={one} alt="a">\n\t\tCaption\n\t</Image>\n\t<Image src={one} alt="b" />\n</Gallery>\n';

const guarded = (body: string) =>
	EditorState.create({
		doc: load(body).state.doc,
		plugins: [history(), carouselItemGuard()],
	});

const inside = (state: EditorState) => galleryPos(state) + 2;

const selected = (
	state: EditorState,
	select: (state: EditorState) => EditorState["selection"],
) => {
	const next = state.applyTransaction(state.tr.setSelection(select(state)));
	const { selection } = next.state;
	return selection instanceof NodeSelection ? selection.node.type.name : null;
};

describe("gallery item guard", () => {
	test("a gap cursor inside an item becomes the gallery", () => {
		const state = guarded(PLAIN);
		expect(
			selected(state, (s) => new GapCursor(s.doc.resolve(inside(s)))),
		).toBe("gallery");
	});

	test("a caret at an item's own level becomes the gallery", () => {
		const state = guarded(PLAIN);
		expect(selected(state, (s) => TextSelection.create(s.doc, inside(s)))).toBe(
			"gallery",
		);
	});

	test("a caret in an item caption becomes the gallery, because the grid shows it read-only", () => {
		const state = guarded(CAPTIONED);
		expect(
			selected(state, (s) => TextSelection.create(s.doc, inside(s) + 1)),
		).toBe("gallery");
	});

	test("selecting an item stays an item", () => {
		const state = guarded(PLAIN);
		expect(
			selected(state, (s) => NodeSelection.create(s.doc, galleryPos(s) + 1)),
		).toBe("image");
	});

	test("no block is inserted into an item", () => {
		const state = guarded(PLAIN);
		const tr = state.tr.insert(inside(state), schema.nodes.paragraph.create());
		expect(state.applyTransaction(tr).state.doc.eq(state.doc)).toBe(true);
	});

	test("undo still brings a removed caption back", () => {
		const state = guarded(CAPTIONED);
		const at = inside(state);
		const caption = state.doc.nodeAt(at)!;
		const removed = state.applyTransaction(
			state.tr.delete(at, at + caption.nodeSize),
		).state;
		let restored = removed;
		undo(removed, (tr) => (restored = removed.applyTransaction(tr).state));
		expect(restored.doc.eq(state.doc)).toBe(true);
	});
});
