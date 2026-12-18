import { describe, expect, test } from "bun:test";
import { gridSpot } from "../src/media/grid-boundary";

const box = (left: number, top: number, width: number, height: number) => ({
	left,
	top,
	right: left + width,
	bottom: top + height,
});

const WIDE_ABOVE_THREE = [
	box(0, 0, 303, 200),
	box(0, 203, 99, 100),
	box(102, 203, 99, 100),
	box(204, 203, 99, 100),
];

describe("where a dragged gallery item lands", () => {
	const spots: [string, number, number, number][] = [
		["the left half of the wide first cell", 40, 100, 0],
		["the right half of the wide first cell", 260, 100, 1],
		["the left half of the second row's middle cell", 110, 250, 2],
		["its right half", 190, 250, 3],
		["past the right edge of the second row", 400, 250, 4],
		["below the grid, under the first small cell", 20, 400, 1],
	];
	test.each(spots)("%s", (_name, x, y, boundary) => {
		expect(gridSpot(WIDE_ABOVE_THREE, x, y)?.boundary).toBe(boundary);
	});

	test("the line marks the hovered cell's nearer edge", () => {
		expect(gridSpot(WIDE_ABOVE_THREE, 190, 250)).toEqual({
			boundary: 3,
			x: 201,
			top: 203,
			height: 100,
		});
	});

	test("an empty grid has no spot", () => {
		expect(gridSpot([], 0, 0)).toBeNull();
	});
});
