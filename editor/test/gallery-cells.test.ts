import "./dom";
import { describe, expect, test } from "bun:test";
import {
	cellMedia,
	markItem,
	placeCells,
} from "../src/nodeviews/gallery-cells";
import { filledItems } from "../src/nodeviews/gallery-render";
import { draggableHost } from "../src/chrome/hover-targets";
import { galleryPos, load, THREE_GALLERY } from "./carousel-fixture";

type Box = { left: number; top: number; width: number; height: number };

const boxed = (element: Element, { left, top, width, height }: Box) => {
	element.getBoundingClientRect = () =>
		({
			left,
			top,
			width,
			height,
			right: left + width,
			bottom: top + height,
		}) as DOMRect;
};

const rendered = () => {
	const gallery = document.createElement("figure");
	gallery.dataset.component = "Gallery";
	const cells = [0, 1]
		.map(
			(index) =>
				`<div class="gallery-cell">${markItem("<figure><img></figure>", index)}</div>`,
		)
		.join("");
	gallery.innerHTML = `<div class="gallery-album">${cells}</div><div data-postkit-slot><div data-component="Image"></div><div data-upload-slot="u"></div><div data-component="Image"></div></div>`;
	const album = gallery.querySelector(".gallery-album")!;
	const [first, second] = gallery.querySelectorAll(".gallery-cell");
	boxed(gallery, { left: 40, top: 100, width: 672, height: 332 });
	boxed(album, { left: 40, top: 116, width: 672, height: 300 });
	boxed(first, { left: 40, top: 116, width: 300, height: 300 });
	boxed(second, { left: 343, top: 116, width: 369, height: 300 });
	const slot = gallery.querySelector<HTMLElement>("[data-postkit-slot]")!;
	return {
		gallery,
		slot,
		items: slot.querySelectorAll<HTMLElement>("[data-component]"),
	};
};

describe("gallery cells", () => {
	test("every element of an item carries its index into the rendered grid", () => {
		expect(markItem("<figure></figure><script></script>", 2)).toBe(
			'<figure data-postkit-item="2"></figure><script data-postkit-item="2"></script>',
		);
	});

	test("each item lies over its own cell, and an upload card takes no cell", () => {
		const { gallery, slot, items } = rendered();
		placeCells(gallery, slot);
		const at = (item: HTMLElement) => [
			item.style.left,
			item.style.top,
			item.style.width,
			item.style.height,
		];
		expect(at(items[0])).toEqual(["0px", "16px", "300px", "300px"]);
		expect(at(items[1])).toEqual(["303px", "16px", "369px", "300px"]);
	});

	test("an item finds its picture in its cell", () => {
		const { gallery, slot, items } = rendered();
		placeCells(gallery, slot);
		expect(cellMedia(items[1])?.dataset.postkitItem).toBe("1");
		expect(cellMedia(gallery)).toBeNull();
	});

	test("an item without a cell is not placed", () => {
		const { gallery, slot, items } = rendered();
		placeCells(gallery, slot);
		gallery.querySelector('[data-postkit-item="1"]')!.remove();
		placeCells(gallery, slot);
		expect(items[1].dataset.postkitCell).toBeUndefined();
		expect(items[0].dataset.postkitCell).toBe("0");
	});

	test("blank items stay out of the grid and the rest keep their indices", () => {
		const { state } = load(
			'<Gallery>\n\t<Image src={one} alt="a" />\n\t<Image alt="" />\n\t<Image src={one} alt="c" />\n</Gallery>\n',
		);
		const gallery = state.doc.nodeAt(galleryPos(state))!;
		expect(filledItems(gallery).map(({ index }) => index)).toEqual([0, 2]);
	});

	test("the handle belongs to the gallery, not to a cell", () => {
		const { state } = load(THREE_GALLERY);
		const gallery = galleryPos(state);
		expect(draggableHost(state.doc, gallery + 1)).toBe(gallery);
		expect(draggableHost(state.doc, gallery)).toBe(gallery);
	});
});
