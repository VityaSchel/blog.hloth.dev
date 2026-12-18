import { describe, expect, test } from "bun:test";
import {
	frameOf,
	frameText,
	keyStep,
	shownTime,
	step,
} from "../src/media/frame-steps";
import { clockOf } from "../src/media/frame-client";

const TEN = Array.from({ length: 30 }, (_, n) => n / 10);
const PHONE = [0, 0.133, 0.15, 0.167, 0.183, 0.2];

const key = (name: string, extra: Partial<KeyboardEvent> = {}) =>
	({
		key: name,
		metaKey: false,
		ctrlKey: false,
		altKey: false,
		shiftKey: false,
		...extra,
	}) as KeyboardEvent;

describe("the picker's frame steps", () => {
	test("← and → move one frame and stop at the ends", () => {
		expect(step(TEN, 12, { kind: "frame", delta: 1 })).toBe(13);
		expect(step(TEN, 0, { kind: "frame", delta: -1 })).toBe(0);
		expect(step(TEN, 29, { kind: "frame", delta: 1 })).toBe(29);
	});

	test("⇧← and ⇧→ move one second of video time", () => {
		expect(step(TEN, 13, { kind: "second", delta: 1 })).toBe(23);
		expect(step(TEN, 13, { kind: "second", delta: -1 })).toBe(3);
		expect(step(TEN, 25, { kind: "second", delta: 1 })).toBe(29);
		expect(step(TEN, 4, { kind: "second", delta: -1 })).toBe(0);
	});

	test("⇧→ still moves past a frame longer than a second", () => {
		expect(step([0, 2, 2.1], 0, { kind: "second", delta: 1 })).toBe(1);
		expect(step([0, 2, 2.1], 1, { kind: "second", delta: -1 })).toBe(0);
	});

	test("Home and End jump to the first and last frame", () => {
		expect(step(TEN, 12, { kind: "edge", end: false })).toBe(0);
		expect(step(TEN, 12, { kind: "edge", end: true })).toBe(29);
	});

	test("the video seeks to the middle of the frame it shows", () => {
		expect(shownTime(TEN, 12)).toBeCloseTo(1.25, 9);
		expect(shownTime(PHONE, 0)).toBeCloseTo(0.0665, 9);
		expect(shownTime(TEN, 29, 3)).toBeCloseTo(2.95, 9);
		expect(shownTime(TEN, 29, 2.92)).toBeCloseTo(2.91, 9);
		for (const index of TEN.keys())
			expect(frameOf(TEN, shownTime(TEN, index, 3))).toBe(index);
	});

	test("a playing video's time maps back to its frame", () => {
		expect(frameOf(PHONE, 0.14)).toBe(1);
		expect(frameOf(PHONE, 5)).toBe(5);
	});

	test("the readout names the time and the frame", () => {
		expect(frameText(TEN, 12)).toBe("0:01.200 · frame 13 of 30");
		expect(clockOf(59.9996)).toBe("1:00.000");
		expect(clockOf(83.25)).toBe("1:23.250");
	});
});

describe("the picker's keys", () => {
	test("map arrows, Home, End, Space and ⌘↵", () => {
		expect(keyStep(key("ArrowRight"), true)).toEqual({
			kind: "frame",
			delta: 1,
		});
		expect(keyStep(key("ArrowLeft", { shiftKey: true }), true)).toEqual({
			kind: "second",
			delta: -1,
		});
		expect(keyStep(key("End"), true)).toEqual({ kind: "edge", end: true });
		expect(keyStep(key(" "), true)).toEqual({ kind: "toggle" });
		expect(keyStep(key("Enter", { metaKey: true }), true)).toEqual({
			kind: "apply",
		});
		expect(keyStep(key("Enter", { ctrlKey: true }), false)).toEqual({
			kind: "apply",
		});
	});

	test("leave other chords to the browser", () => {
		expect(keyStep(key("ArrowLeft", { metaKey: true }), true)).toBeNull();
		expect(keyStep(key("ArrowRight", { altKey: true }), true)).toBeNull();
		expect(keyStep(key("Enter"), true)).toBeNull();
		expect(keyStep(key("Home", { shiftKey: true }), true)).toBeNull();
		expect(keyStep(key("a"), true)).toBeNull();
	});
});
