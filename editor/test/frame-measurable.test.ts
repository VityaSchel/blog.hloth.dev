import { describe, expect, test } from "bun:test";
import "./dom";
import { frameMeasurable, type Rect } from "../src/chrome/geometry";

const box = (rect: DOMRect) => [rect.x, rect.y, rect.width, rect.height];

describe("a floating anchor measured inside the frame", () => {
	test("keeps its last box while the anchor is gone as the menu closes", () => {
		let anchor: Rect | null = { left: 10, top: 20, right: 110, bottom: 44 };
		const frame = document.createElement("div");
		const measurable = frameMeasurable(
			() => anchor,
			() => frame,
		);
		expect(box(measurable.getBoundingClientRect())).toEqual([10, 20, 100, 24]);
		anchor = null;
		expect(box(measurable.getBoundingClientRect())).toEqual([10, 20, 100, 24]);
	});

	test("measures an empty box at the frame before it ever had one", () => {
		const measurable = frameMeasurable(
			() => null,
			() => null,
		);
		expect(box(measurable.getBoundingClientRect())).toEqual([0, 0, 0, 0]);
	});
});
