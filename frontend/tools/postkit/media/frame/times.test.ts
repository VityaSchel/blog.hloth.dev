import { describe, expect, test } from "bun:test";
import { frameAt, millisecondsOf, seekArgs, seekPoint } from "./times";

const STEADY = [0, 0.1, 0.2, 0.3, 0.4];
const PHONE = [0, 0.133, 0.15, 0.167, 0.183, 0.2];

describe("frameAt", () => {
	test("finds the frame whose interval holds the time", () => {
		expect(frameAt(STEADY, 0)).toBe(0);
		expect(frameAt(STEADY, 0.05)).toBe(0);
		expect(frameAt(STEADY, 0.1)).toBe(1);
		expect(frameAt(STEADY, 0.2999)).toBe(2);
		expect(frameAt(STEADY, 9)).toBe(4);
	});

	test("holds a long first frame of a variable-rate phone clip", () => {
		expect(frameAt(PHONE, 0.1)).toBe(0);
		expect(frameAt(PHONE, 0.14)).toBe(1);
		expect(frameAt(PHONE, 0.15)).toBe(2);
	});

	test("stays at the first frame before it and on an empty list", () => {
		expect(frameAt(STEADY, -1)).toBe(0);
		expect(frameAt([], 3)).toBe(0);
	});
});

describe("seekPoint", () => {
	test("is 0 for the first frame and the midpoint after the previous one", () => {
		expect(seekPoint(STEADY, 0)).toBe(0);
		expect(seekPoint(STEADY, 3)).toBeCloseTo(0.25, 9);
		expect(seekPoint(PHONE, 1)).toBeCloseTo(0.0665, 9);
	});

	test("lands inside the chosen frame and past the one before it", () => {
		for (const times of [STEADY, PHONE])
			for (let index = 1; index < times.length; index += 1) {
				const at = seekPoint(times, index);
				expect(at).toBeGreaterThan(times[index - 1]);
				expect(at).toBeLessThan(times[index]);
			}
	});

	test("survives the WebM's millisecond rounding of NTSC rates", () => {
		const exact = Array.from({ length: 90 }, (_, n) => (n * 1001) / 30_000);
		const rounded = exact.map((time) => Math.round(time * 1000) / 1000);
		for (let index = 1; index < exact.length; index += 1) {
			const at = seekPoint(rounded, index);
			expect(at).toBeGreaterThan(exact[index - 1]);
			expect(at).toBeLessThanOrEqual(exact[index]);
		}
	});
});

describe("millisecondsOf", () => {
	test("names the frame by its start in whole milliseconds", () => {
		expect(millisecondsOf(PHONE, 1)).toBe(133);
		expect(millisecondsOf([0, 1 / 30], 1)).toBe(33);
	});
});

describe("seekArgs", () => {
	test("reads the first frame without any seek", () => {
		expect(seekArgs("/in.mov", 0)).toEqual(["-i", "/in.mov"]);
	});

	test("seeks after -i alone when the frame is near the start", () => {
		expect(seekArgs("/in.mov", 1.25)).toEqual([
			"-i",
			"/in.mov",
			"-ss",
			"1.250000",
		]);
	});

	test("jumps near a later frame, then seeks exactly after -i", () => {
		const args = seekArgs("/in.mov", 12.345);
		expect(args).toEqual([
			"-ss",
			"9.345000",
			"-i",
			"/in.mov",
			"-ss",
			"3.000000",
		]);
		expect(Number(args[1]) + Number(args[5])).toBeCloseTo(12.345, 6);
	});
});
