import { describe, expect, test } from "bun:test";
import { NodeSelection, type EditorState } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import { carouselAt, moveItemOut, splitCarousel } from "../src/media/carousel";
import { THREE, alts, body, carouselPos, load } from "./carousel-fixture";

const carouselOf = (state: EditorState) =>
	carouselAt(state.doc, carouselPos(state))!;

const topLevel = (state: EditorState) => {
	const names: string[] = [];
	state.doc.forEach((node) => names.push(node.type.name));
	return names;
};

const withHistory = (state: EditorState) =>
	state.reconfigure({ plugins: [history()] });

const undone = (state: EditorState) => {
	let result = state;
	undo(state, (tr) => (result = state.apply(tr)));
	return result;
};

describe("split a carousel into images", () => {
	test("three items become three Image blocks in order, with their props", () => {
		const { state, baseline } = load(THREE);
		const split = state.apply(splitCarousel(state, carouselOf(state)));
		expect(topLevel(split)).toEqual(["image", "image", "image"]);
		expect(body(split, baseline)).toBe(
			'<Image src={one} alt="a" />\n\n<Image src={one} alt="b" />\n\n<Image src={one} alt="c" />\n',
		);
		expect(schema.nodes.doc.validContent(split.doc.content)).toBe(true);
	});

	test("the first image is selected", () => {
		const { state } = load(THREE);
		const split = state.apply(splitCarousel(state, carouselOf(state)));
		expect(split.selection).toBeInstanceOf(NodeSelection);
		expect((split.selection as NodeSelection).node.type.name).toBe("image");
		expect(split.selection.from).toBe(carouselPos(state));
	});

	test("one undo brings the carousel back", () => {
		const { state, baseline } = load(THREE);
		const tracked = withHistory(state);
		const split = tracked.apply(splitCarousel(tracked, carouselOf(tracked)));
		const back = undone(split);
		expect(body(back, baseline)).toBe(THREE);
		expect(alts(back)).toEqual(["a", "b", "c"]);
	});
});

describe("move an item out of a carousel", () => {
	test("the item becomes its own Image right after the carousel", () => {
		const { state, baseline } = load(THREE);
		const moved = state.apply(moveItemOut(state, carouselOf(state), 1)!);
		expect(alts(moved)).toEqual(["a", "c"]);
		expect(topLevel(moved)).toEqual(["carousel", "image"]);
		expect(body(moved, baseline)).toBe(
			'<Carousel>\n\t<Image src={one} alt="a" />\n\t<Image src={one} alt="c" />\n</Carousel>\n\n<Image src={one} alt="b" />\n',
		);
		const selection = moved.selection as NodeSelection;
		expect(selection.node.type.name).toBe("image");
		expect(moved.doc.nodeAt(selection.from)).toBe(selection.node);
	});

	test("moving the only item out replaces the carousel with it", () => {
		const one = '<Carousel>\n\t<Image src={one} alt="a" />\n</Carousel>\n';
		const { state, baseline } = load(one);
		const moved = state.apply(moveItemOut(state, carouselOf(state), 0)!);
		expect(topLevel(moved)).toEqual(["image"]);
		expect(body(moved, baseline)).toBe('<Image src={one} alt="a" />\n');
	});

	test("one undo puts the item back in place", () => {
		const { state, baseline } = load(THREE);
		const tracked = withHistory(state);
		const moved = tracked.apply(moveItemOut(tracked, carouselOf(tracked), 0)!);
		expect(body(undone(moved), baseline)).toBe(THREE);
	});

	test("an index outside the carousel does nothing", () => {
		const { state } = load(THREE);
		expect(moveItemOut(state, carouselOf(state), 3)).toBeNull();
		expect(moveItemOut(state, carouselOf(state), -1)).toBeNull();
	});
});
