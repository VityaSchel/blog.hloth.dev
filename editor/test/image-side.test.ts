import { describe, expect, test } from "bun:test";
import type { JsxAttribute } from "../src/mdx-doc/attributes";
import {
	defaultTilt,
	sideOf,
	tidyTilt,
	tiltOf,
	withSide,
	withTilt,
} from "../src/chrome/image-side";

const ALT: JsxAttribute = { kind: "string", name: "alt", value: "A cat" };
const SRC: JsxAttribute = { kind: "expression", name: "src", value: "img" };
const side = (value: string): JsxAttribute => ({
	kind: "string",
	name: "side",
	value,
});
const rotate = (value: string): JsxAttribute => ({
	kind: "expression",
	name: "rotate",
	value,
});

describe("image side placement", () => {
	test("reads only left and right as a side", () => {
		expect(sideOf([SRC, side("left")])).toBe("left");
		expect(sideOf([SRC, side("right")])).toBe("right");
		expect(sideOf([SRC, side("center")])).toBeNull();
		expect(sideOf([SRC, ALT])).toBeNull();
	});

	test("the default tilt leans away from the text like Sketch", () => {
		expect(defaultTilt("right")).toBe(4);
		expect(defaultTilt("left")).toBe(-4);
	});

	test("reads the tilt from the rotate expression", () => {
		expect(tiltOf([rotate("-6")])).toBe(-6);
		expect(tiltOf([rotate(" 0 ")])).toBe(0);
		expect(tiltOf([rotate("angle")])).toBeNull();
		expect(tiltOf([SRC])).toBeNull();
	});

	test("placing appends side after the author's attributes and keeps rotate", () => {
		expect(withSide([SRC, ALT], "right")).toEqual([SRC, ALT, side("right")]);
		expect(withSide([SRC, side("right"), ALT, rotate("-6")], "left")).toEqual([
			SRC,
			side("left"),
			ALT,
			rotate("-6"),
		]);
	});

	test("back in the text drops side and rotate together", () => {
		expect(withSide([SRC, side("left"), rotate("0"), ALT], null)).toEqual([
			SRC,
			ALT,
		]);
	});

	test("a tilt equal to the side's default is not written", () => {
		const right = [SRC, side("right")];
		expect(withTilt(right, 4)).toEqual(right);
		expect(withTilt([...right, rotate("-6")], 4)).toEqual(right);
		expect(withTilt([SRC, side("left")], -4)).toEqual([SRC, side("left")]);
		expect(withTilt(right, 0)).toEqual([...right, rotate("0")]);
		expect(withTilt(right, -6)).toEqual([...right, rotate("-6")]);
		expect(withTilt([...right, rotate("-6")], null)).toEqual(right);
	});

	test("a tilt without a side changes nothing", () => {
		expect(withTilt([SRC, ALT], 10)).toEqual([SRC, ALT]);
	});

	test.each([
		["7", 7],
		["-3.6", -4],
		["90", 45],
		["-100", -45],
		["-0", 0],
		["", null],
		["tilt", null],
	])("tidyTilt(%p) is %p", (text, expected) => {
		expect(tidyTilt(text)).toBe(expected);
	});
});
