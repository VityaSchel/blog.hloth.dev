import "./dom";
import { describe, expect, test } from "bun:test";
import { contextPress, holdContextPress } from "../src/nodeviews/context-press";

const press = (button: number) =>
	new MouseEvent("mousedown", { button, cancelable: true });

describe("a right press on a component leaves the selection to the block menu", () => {
	test("the secondary button is a context press, the primary is not", () => {
		expect(contextPress(press(2))).toBe(true);
		expect(contextPress(press(0))).toBe(false);
		expect(contextPress(press(1))).toBe(false);
		expect(contextPress(new KeyboardEvent("keydown"))).toBe(false);
	});

	test("a right press is held: its default is prevented", () => {
		const event = press(2);
		expect(holdContextPress(event)).toBe(true);
		expect(event.defaultPrevented).toBe(true);
	});

	test("a left press passes through untouched", () => {
		const event = press(0);
		expect(holdContextPress(event)).toBe(false);
		expect(event.defaultPrevented).toBe(false);
	});
});
