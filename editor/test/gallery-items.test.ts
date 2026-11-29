import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import {
	albumAround,
	albumAt,
	albumEnd,
	isAlbum,
	moveItemOut,
	selectedItem,
	splitCarousel,
} from "../src/media/carousel";
import {
	itemRows,
	moveAt,
	removeAt,
	selectItem,
	stepSelected,
} from "../src/ui/content/carousel-list";
import { placeUpload } from "../src/media/place";
import { nodeEscape } from "../src/plugins/node-typing";
import {
	alts,
	body,
	galleryPos,
	load,
	result,
	THREE_GALLERY,
} from "./carousel-fixture";

const open = (source = THREE_GALLERY) => {
	const { baseline, state } = load(source);
	const live = EditorState.create({ doc: state.doc, plugins: [history()] });
	return { baseline, state: live, album: albumAt(live.doc, galleryPos(live))! };
};

const undone = (state: EditorState) => {
	let next = state;
	undo(state, (tr) => (next = state.apply(tr)));
	return next;
};

describe("a gallery is an album", () => {
	test("positions on it and inside it resolve to it", () => {
		const { state, album } = open();
		expect(isAlbum(album.node)).toBe(true);
		expect(albumAround(state.doc, album.pos + 2)?.pos).toBe(album.pos);
		expect(albumAt(state.doc, album.pos)?.pos).toBe(album.pos);
		expect(itemRows(album).map((row) => row.alt)).toEqual(["a", "b", "c"]);
	});

	test("moving an item reorders it, and one undo restores the bytes", () => {
		const { baseline, state, album } = open();
		const moved = state.apply(moveAt(state, album, 0, 2)!);
		expect(alts(moved)).toEqual(["b", "c", "a"]);
		moved.doc.check();
		expect(body(undone(moved), baseline)).toBe(THREE_GALLERY);
	});

	test("removing an item keeps the others, and one undo restores the bytes", () => {
		const { baseline, state, album } = open();
		const removed = state.apply(removeAt(state, album, 1));
		expect(alts(removed)).toEqual(["a", "c"]);
		removed.doc.check();
		expect(body(undone(removed), baseline)).toBe(THREE_GALLERY);
	});

	test("removing the last item removes the gallery, and one undo restores it", () => {
		const source = '<Gallery>\n\t<Image src={one} alt="a" />\n</Gallery>\n';
		const { baseline, state, album } = open(source);
		const removed = state.apply(removeAt(state, album, 0));
		expect(galleryPos(removed)).toBe(-1);
		removed.doc.check();
		expect(body(undone(removed), baseline)).toBe(source);
	});

	test("an upload at its end is written on its own line like the rest", () => {
		const { baseline, state, album } = open();
		const placed = state.apply(placeUpload(state, albumEnd(album), result));
		expect(body(placed, baseline)).toContain(
			'\t<Image src={one} alt="c" />\n\t<Image src={imgabc} alt="" />\n</Gallery>',
		);
	});

	test("moving an item out puts it after the gallery", () => {
		const { baseline, state, album } = open();
		const out = state.apply(moveItemOut(state, album, 0)!);
		expect(body(out, baseline)).toContain(
			'</Gallery>\n\n<Image src={one} alt="a" />',
		);
	});

	test("splitting leaves one image block per item", () => {
		const { state, album } = open();
		const split = state.apply(splitCarousel(state, album));
		expect(galleryPos(split)).toBe(-1);
		expect(
			split.doc.children.filter((node) => node.type.name === "image").length,
		).toBe(3);
	});

	test("arrows step between items and stop at the ends", () => {
		const { state, album } = open();
		const first = state.apply(selectItem(state, album, 0)!);
		expect(selectedItem(first)?.index).toBe(0);
		expect(stepSelected(first, -1)?.tr).toBeNull();
		const second = first.apply(stepSelected(first, 1)!.tr!);
		expect(selectedItem(second)?.index).toBe(1);
	});

	test("Escape on an item selects the gallery", () => {
		const { state, album } = open();
		const first = state.apply(selectItem(state, album, 0)!);
		let next = first;
		nodeEscape(first, (tr) => (next = first.apply(tr)));
		expect((next.selection as NodeSelection).node.type.name).toBe("gallery");
	});
});
