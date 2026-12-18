import { describe, expect, test } from "bun:test";
import { droppedHints } from "../src/ui/primitives/footer-fit";

const widths = { navigate: 82, choose: 66, close: 62 };
const gap = 12;
const shell280 = 264;
const palette360 = 344;

describe("CommandFooter drops hints only on real overflow", () => {
	test("a 280 shell with no left slot keeps all three hints", () => {
		expect(droppedHints({ available: shell280, gap, widths })).toEqual([]);
	});

	test("a 360 palette with a left slot keeps all three and lets the left truncate", () => {
		expect(
			droppedHints({ available: palette360, gap, widths, minLeft: 48 }),
		).toEqual([]);
	});

	test("a 280 shell with a left slot drops Esc first", () => {
		expect(
			droppedHints({ available: shell280, gap, widths, minLeft: 48 }),
		).toEqual(["close"]);
	});

	test("then Navigate, and the verb always stays", () => {
		expect(droppedHints({ available: 140, gap, widths, minLeft: 48 })).toEqual([
			"close",
			"navigate",
		]);
		expect(droppedHints({ available: 20, gap, widths })).toEqual([
			"close",
			"navigate",
		]);
	});

	test("an exact fit and subpixel rounding keep every hint", () => {
		expect(droppedHints({ available: 234, gap, widths })).toEqual([]);
		expect(droppedHints({ available: 233.6, gap, widths })).toEqual([]);
		expect(droppedHints({ available: 233, gap, widths })).toEqual(["close"]);
	});

	test("an unmeasured footer drops nothing", () => {
		expect(droppedHints({ available: 0, gap, widths })).toEqual([]);
	});
});
