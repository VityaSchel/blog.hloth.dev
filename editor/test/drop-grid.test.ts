import "./dom";
import { describe, expect, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import { measureGaps } from "../src/chrome/drop-gaps";
import { pickGap } from "../src/chrome/drop-pick";
import type { Placement } from "../src/chrome/drop-rules";
import { galleryPos, load, THREE_GALLERY } from "./carousel-fixture";

type Box = [left: number, top: number, width: number, height: number];

const WIDE_OVER_TWO: Box[] = [
	[40, 100, 672, 300],
	[40, 403, 334, 200],
	[377, 403, 335, 200],
];

const element = ([left, top, width, height]: Box) => {
	const dom = document.createElement("div");
	dom.getBoundingClientRect = () =>
		({
			left,
			top,
			width,
			height,
			right: left + width,
			bottom: top + height,
		}) as DOMRect;
	return dom;
};

const gaps = () => {
	const { state } = load(THREE_GALLERY);
	const pos = galleryPos(state);
	const figure = element([40, 84, 672, 535]);
	const cells = WIDE_OVER_TWO.map(element);
	figure.append(...cells);
	const at = new Map<number, Element>([[pos, figure]]);
	state.doc
		.nodeAt(pos)!
		.forEach((_item, offset, index) => at.set(pos + 1 + offset, cells[index]));
	const view = {
		state,
		dom: figure,
		nodeDOM: (p: number) => at.get(p) ?? null,
		domAtPos: () => ({ node: figure, offset: 0 }),
	} as unknown as EditorView;
	const placements: Placement[] = [0, 1, 2, 3].map((index) => ({
		kind: "sibling",
		parent: pos,
		index,
	}));
	return measureGaps(view, placements);
};

const indexAt = (x: number, y: number) => {
	const placement = pickGap(gaps(), x, y)?.placement;
	return placement?.kind === "sibling" ? placement.index : null;
};

describe("an image block dragged over a gallery", () => {
	test("is offered one upright line per cell edge, as tall as the cell", () => {
		expect(
			gaps().map(({ line }) => [line.axis, line.at, line.top, line.bottom]),
		).toEqual([
			["x", 40, 100, 400],
			["x", 40, 403, 603],
			["x", 377, 403, 603],
			["x", 712, 403, 603],
		]);
	});

	test.each([
		["over the wide first cell", 60, 200, 0],
		["at the start of the second row", 60, 500, 1],
		["between the two small cells", 380, 500, 2],
		["at the end of the second row", 690, 500, 3],
	])("lands %s", (_name, x, y, index) => {
		expect(indexAt(x, y)).toBe(index);
	});
});
