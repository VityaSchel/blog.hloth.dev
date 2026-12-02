import "./dom";
import { describe, expect, mock, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import { galleryPos, load, THREE_GALLERY } from "./carousel-fixture";

class NoBlankCard {
	active = false;
	show = () => false;
	select = () => undefined;
	stopEvent = () => false;
	ignoreMutation = () => false;
	destroy = () => undefined;
}

mock.module("../src/nodeviews/blank-card", () => ({ BlankCard: NoBlankCard }));

const { GalleryItemView } = await import("../src/nodeviews/gallery-item");
const { markItem, placeCells } = await import("../src/nodeviews/gallery-cells");

const REVEAL = "data-postkit-reveal";

const BLURRED =
	'<figure><div class="flex"><div class="image-blur"><details class="image-blur-toggle" inert=""><summary>Show image</summary></details><a class="img-container"><picture><img></picture></a></div></div></figure>';

const album = (gallery: HTMLElement) => {
	const cells = [0, 1, 2]
		.map(
			(index) => `<div class="gallery-cell">${markItem(BLURRED, index)}</div>`,
		)
		.join("");
	gallery.querySelector(".gallery-album")!.innerHTML = cells;
};

const setup = () => {
	const { state } = load(THREE_GALLERY);
	const pos = galleryPos(state);
	const node = state.doc.nodeAt(pos)!;
	const view = {
		state,
		dom: document.createElement("div"),
	} as unknown as EditorView;
	const gallery = document.createElement("figure");
	gallery.dataset.component = "Gallery";
	gallery.innerHTML =
		'<div class="gallery-album"></div><div data-postkit-slot></div>';
	album(gallery);
	const slot = gallery.querySelector<HTMLElement>("[data-postkit-slot]")!;
	let offset = pos + 1;
	const views = node.children.map((child) => {
		const at = offset;
		offset += child.nodeSize;
		const item = new GalleryItemView(child, view, () => at);
		slot.append(item.dom);
		return item;
	});
	placeCells(gallery, slot);
	const media = (index: number) =>
		gallery.querySelector<HTMLElement>(`[data-postkit-item="${index}"]`)!;
	return { gallery, slot, views, media };
};

describe("a selected gallery item shows its own picture unblurred", () => {
	test("selecting an item marks its rendered picture, and only that one", () => {
		const { views, media } = setup();
		views[1]!.selectNode();
		expect(media(1).hasAttribute(REVEAL)).toBe(true);
		expect(media(0).hasAttribute(REVEAL)).toBe(false);
		expect(media(2).hasAttribute(REVEAL)).toBe(false);
	});

	test("deselecting it blurs the picture again", () => {
		const { views, media } = setup();
		views[1]!.selectNode();
		views[1]!.deselectNode();
		expect(media(1).hasAttribute(REVEAL)).toBe(false);
	});

	test("a grid rendered again while the item is selected keeps it revealed", () => {
		const { gallery, slot, views, media } = setup();
		views[2]!.selectNode();
		album(gallery);
		expect(media(2).hasAttribute(REVEAL)).toBe(false);
		placeCells(gallery, slot);
		expect(media(2).hasAttribute(REVEAL)).toBe(true);
		expect(media(0).hasAttribute(REVEAL)).toBe(false);
	});

	test("selection never opens the reveal control itself", () => {
		const { gallery, views } = setup();
		views[0]!.selectNode();
		for (const details of gallery.querySelectorAll("details"))
			expect(details.open).toBe(false);
	});
});
