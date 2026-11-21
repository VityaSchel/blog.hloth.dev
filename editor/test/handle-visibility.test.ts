import { describe, expect, test } from "bun:test";
import {
	hoverPoint,
	initialVisibility,
	MOVE_TO_SHOW,
	reduceVisibility,
	SCROLL_SETTLE_MS,
	type Visibility,
	type VisibilityEvent,
} from "../src/chrome/handle-visibility";

const run = (...events: VisibilityEvent[]): Visibility =>
	events.reduce(reduceVisibility, initialVisibility);

const at = (x: number, y = 100) => ({ type: "move", point: { x, y } }) as const;
const key = (name: string) => ({ type: "key", key: name }) as const;

describe("handle visibility", () => {
	test("a pointer over a block shows the handle there", () => {
		expect(hoverPoint(run(at(50)))).toEqual({ x: 50, y: 100 });
	});

	test("typing a character hides it", () => {
		expect(hoverPoint(run(at(50), key("a")))).toBeNull();
		expect(hoverPoint(run(at(50), key("Enter")))).toBeNull();
	});

	for (const modifier of ["Shift", "Alt", "Meta", "Control", "CapsLock"])
		test(`${modifier} alone keeps it, so a modifier-click works`, () => {
			expect(hoverPoint(run(at(50), key(modifier)))).toEqual({
				x: 50,
				y: 100,
			});
		});

	test(`a pointer move under ${MOVE_TO_SHOW} px keeps it hidden after typing`, () => {
		expect(hoverPoint(run(at(50), key("a"), at(52, 102)))).toBeNull();
	});

	test(`a pointer move of ${MOVE_TO_SHOW} px brings it back`, () => {
		expect(hoverPoint(run(at(50), key("a"), at(50 + MOVE_TO_SHOW)))).toEqual({
			x: 50 + MOVE_TO_SHOW,
			y: 100,
		});
	});

	test("block mode keeps the hover hidden, so the handle shows on the selected block", () => {
		expect(
			hoverPoint(run(at(50), key("Escape"), { type: "blockMode" })),
		).toBeNull();
	});

	test(`after block mode a pointer move of ${MOVE_TO_SHOW} px brings the hover back`, () => {
		expect(
			hoverPoint(run(at(50), { type: "blockMode" }, at(50 + MOVE_TO_SHOW))),
		).toEqual({ x: 50 + MOVE_TO_SHOW, y: 100 });
	});

	test("a scroll event hides it, even while the pointer moves", () => {
		expect(hoverPoint(run(at(50), { type: "scroll", at: 0 }))).toBeNull();
		expect(
			hoverPoint(run(at(50), { type: "scroll", at: 0 }, at(80))),
		).toBeNull();
	});

	test(`it comes back ${SCROLL_SETTLE_MS} ms after the last scroll at the last pointer position`, () => {
		const scrolled = run(
			at(50),
			{ type: "scroll", at: 0 },
			{ type: "scroll", at: 100 },
		);
		const stale = reduceVisibility(scrolled, {
			type: "settle",
			scrolledAt: 0,
		});
		expect(hoverPoint(stale)).toBeNull();
		const settled = reduceVisibility(scrolled, {
			type: "settle",
			scrolledAt: 100,
		});
		expect(hoverPoint(settled)).toEqual({ x: 50, y: 100 });
	});

	test(`a settle that lands at ${SCROLL_SETTLE_MS - 1} ms after the only scroll still brings it back on the next move`, () => {
		const scrolled = run(at(50), { type: "scroll", at: 1000 });
		const settled = reduceVisibility(scrolled, {
			type: "settle",
			scrolledAt: 1000,
		});
		expect(hoverPoint(reduceVisibility(settled, at(60)))).toEqual({
			x: 60,
			y: 100,
		});
	});

	test("a marquee press hides it until the button is released", () => {
		const pressed = run(at(50), { type: "marquee" }, at(60, 300));
		expect(hoverPoint(pressed)).toBeNull();
		expect(hoverPoint(reduceVisibility(pressed, { type: "release" }))).toEqual({
			x: 60,
			y: 300,
		});
	});
});
