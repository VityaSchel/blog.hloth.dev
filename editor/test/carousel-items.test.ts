import { describe, expect, test } from "bun:test";
import { NodeSelection } from "prosemirror-state";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { structuralKeys } from "../src/plugins/keys";
import {
	carouselAround,
	carouselAt,
	itemPositions,
	moveItem,
	removeItem,
	selectedItem,
} from "../src/media/carousel";
import { THREE, alts, body, carouselPos, load } from "./carousel-fixture";

describe("carousel items", () => {
	test("move an item right and left, keeping it selected", () => {
		const { state } = load(THREE);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const right = state.apply(moveItem(state, carousel, 0, 1)!);
		expect(alts(right)).toEqual(["b", "a", "c"]);
		expect(selectedItem(right)?.index).toBe(1);
		const back = right.apply(
			moveItem(right, carouselAt(right.doc, carouselPos(right))!, 1, -1)!,
		);
		expect(alts(back)).toEqual(["a", "b", "c"]);
	});

	test("moving past either end does nothing", () => {
		const { state } = load(THREE);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		expect(moveItem(state, carousel, 0, -1)).toBeNull();
		expect(moveItem(state, carousel, 2, 1)).toBeNull();
	});

	test("moving to the end serializes cleanly", () => {
		const { state, baseline } = load(THREE);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const moved = state.apply(moveItem(state, carousel, 1, 1)!);
		expect(alts(moved)).toEqual(["a", "c", "b"]);
		expect(body(moved, baseline)).toContain(
			'alt="c" />\n\t<Image src={one} alt="b" />',
		);
	});

	test("removing an item deletes it; removing the last leaves a blank slot", () => {
		const { state, baseline } = load(
			'<Carousel>\n\t<Image src={one} alt="a" />\n</Carousel>\n',
		);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const blank = state.apply(removeItem(state, carousel, 0));
		const left = carouselAt(blank.doc, carouselPos(blank))!;
		expect(left.node.childCount).toBe(1);
		expect(alts(blank)).toEqual([""]);
		expect(serializeDoc(blank.doc, baseline)).toEndWith(
			'\n\n<Carousel>\n\t<Image alt="" />\n</Carousel>\n',
		);
		const three = load(THREE).state;
		const removed = three.apply(
			removeItem(three, carouselAt(three.doc, carouselPos(three))!, 1),
		);
		expect(alts(removed)).toEqual(["a", "c"]);
	});

	test("a selected item reports its carousel and index", () => {
		const { state } = load(THREE);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const second = itemPositions(carousel)[1];
		const selected = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, second)),
		);
		expect(selectedItem(selected)).toMatchObject({ index: 1 });
		expect(carouselAround(state.doc, second + 1)?.pos).toBe(carousel.pos);
		expect(carouselAround(state.doc, carousel.pos)).toBeNull();
	});

	test("Backspace on the only selected item leaves the hand-written blank", () => {
		const { state, baseline } = load(
			'<Carousel>\n\t<Image src={one} alt="a" />\n</Carousel>\n',
		);
		const carousel = carouselAt(state.doc, carouselPos(state))!;
		const only = itemPositions(carousel)[0];
		const selected = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, only)),
		);
		let next = selected;
		structuralKeys.Backspace(selected, (tr) => (next = selected.apply(tr)));
		expect(serializeDoc(next.doc, baseline)).toEndWith(
			'\n\n<Carousel>\n\t<Image alt="" />\n</Carousel>\n',
		);
	});
});
