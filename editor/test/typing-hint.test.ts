import { describe, expect, test } from "bun:test";
import {
	HINT_GAP,
	HINT_HEIGHT,
	hintPlacement,
} from "../src/chrome/typing-hint";

const block = { left: 40, top: 300, bottom: 360 };

describe("typing hint placement", () => {
	test("a head that is the last block shows the hint below it", () => {
		expect(hintPlacement(block, "below", 900)).toEqual({
			left: 40,
			top: 360 + HINT_GAP,
		});
	});

	test("a head that is the first block shows the hint above it", () => {
		expect(hintPlacement(block, "above", 900).top).toBe(
			300 - HINT_GAP - HINT_HEIGHT,
		);
	});

	test("the hint flips when its side has no room", () => {
		expect(hintPlacement({ ...block, bottom: 880 }, "below", 900).top).toBe(
			300 - HINT_GAP - HINT_HEIGHT,
		);
		expect(hintPlacement({ ...block, top: 10 }, "above", 900).top).toBe(
			360 + HINT_GAP,
		);
	});

	test("the hint keeps 8 px from the window edge", () => {
		expect(hintPlacement({ ...block, left: 0 }, "below", 900).left).toBe(8);
	});
});
