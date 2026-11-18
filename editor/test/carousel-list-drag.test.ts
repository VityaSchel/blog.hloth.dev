import { describe, expect, test } from "bun:test";
import "./dom";
import {
	autoscrollSpeed,
	EDGE,
	MAX_SPEED,
} from "../src/ui/content/carousel-list-drag.svelte";
import { rowsAt, slotPlaces } from "../src/ui/content/carousel-slots";

describe("list autoscroll while dragging a row", () => {
	const [top, bottom] = [100, 550];

	test.each([
		["the middle of the list", 300, 0],
		["just outside the top band", top + EDGE, 0],
		["just outside the bottom band", bottom - EDGE, 0],
		["the top edge", top, -MAX_SPEED],
		["above the top edge", top - 10, -MAX_SPEED],
		["the bottom edge", bottom, MAX_SPEED],
		["half-way into the bottom band", bottom - EDGE / 2, MAX_SPEED / 2],
		["one pixel into the top band", top + EDGE - 1, -1],
	])("%s scrolls by %p", (_, y, speed) => {
		expect(autoscrollSpeed(y as number, top, bottom)).toBe(speed as number);
	});

	test("a list shorter than both bands never scrolls", () => {
		expect(autoscrollSpeed(10, 0, EDGE * 2 - 1)).toBe(0);
	});

	test("speed grows the closer the pointer gets", () => {
		const speeds = [30, 20, 10, 0].map((gap) =>
			autoscrollSpeed(bottom - gap, top, bottom),
		);
		expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
		expect(Math.max(...speeds)).toBe(MAX_SPEED);
	});
});

describe("uploading rows sit at their slot in the strip", () => {
	const strip = (markup: string) => {
		const root = document.createElement("div");
		root.innerHTML = markup;
		return root;
	};
	const ITEM = '<figure data-component="Image"></figure>';
	const SLOT = (id: string) => `<div data-upload-slot="${id}"></div>`;

	test("a slot counts the items before it", () => {
		const root = strip(
			[SLOT("a"), ITEM, ITEM, SLOT("b"), ITEM, SLOT("c"), SLOT("d")].join(""),
		);
		expect(slotPlaces(root)).toEqual([
			{ id: "a", at: 0 },
			{ id: "b", at: 2 },
			{ id: "c", at: 3 },
			{ id: "d", at: 3 },
		]);
	});

	test("no strip gives no rows", () => {
		expect(slotPlaces(null)).toEqual([]);
	});

	test("rows land before their item, and the rest after the last row", () => {
		const uploads = [
			{ id: "a", at: 0 },
			{ id: "b", at: 2 },
			{ id: "c", at: 3 },
			{ id: "d", at: 9 },
		];
		const ids = (index: number, last: boolean) =>
			rowsAt(uploads, index, last).map((upload) => upload.id);
		expect(ids(0, false)).toEqual(["a"]);
		expect(ids(1, false)).toEqual([]);
		expect(ids(2, false)).toEqual(["b"]);
		expect(ids(3, true)).toEqual(["c", "d"]);
	});
});
