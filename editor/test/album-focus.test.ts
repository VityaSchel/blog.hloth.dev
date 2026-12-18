import "./dom";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "bun:test";
import { fieldToFocus } from "../src/nodeviews/placeholder";
import { galleryPos, load, THREE_GALLERY } from "./carousel-fixture";

const source = (name: string) =>
	readFileSync(
		new URL(`../src/ui/inspector/${name}.svelte`, import.meta.url),
		"utf8",
	);

const opening = (name: string, tag: string) =>
	new RegExp(`<${tag}\\b[^>]*class=(?:"|\\{cn\\("?)([^">]*)`).exec(
		source(name),
	)?.[1] ?? "";

const panel = () => {
	const root = document.createElement("div");
	root.innerHTML = `<div class="${opening("AlbumDisplay", "div")}"><button id="carousel">Carousel</button><button id="gallery">Gallery</button></div><section class="${opening("CarouselItems", "section")}"><button id="row-0">Row</button></section>`;
	return root;
};

describe("opening a carousel's or gallery's settings", () => {
	test("focuses the first item, not the Display as switch above it", () => {
		const { state } = load(THREE_GALLERY);
		const gallery = state.doc.nodeAt(galleryPos(state))!;
		expect(fieldToFocus(panel(), gallery)?.id).toBe("row-0");
	});

	test("the items list is a field, so it is what gets focus", () => {
		expect(opening("CarouselItems", "section")).toContain("postkit-field");
	});
});
