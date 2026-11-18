import { describe, expect, test } from "bun:test";
import { placeMenu, pointAnchor } from "../src/chrome/menu-placement";
import {
	MENU_CAP,
	MENU_OFFSET,
	MENU_PADDING,
	snappedOffset,
	type Box,
} from "../src/chrome/menu-position";

const MENU = { width: 208, height: 300 };
const grip = (left: number, top: number): Box => ({
	left,
	top,
	right: left + 24,
	bottom: top + 24,
});
const viewport = (width: number, height = 900) => ({ width, height });

describe("menu placement · below the grip", () => {
	for (const width of [700, 720, 800, 1280, 1600])
		test(`at ${width} the menu sits below the grip, start-aligned, with no scroll`, () => {
			const anchor = grip(40, 200);
			expect(placeMenu(anchor, MENU, viewport(width))).toEqual({
				side: "bottom",
				x: 40,
				y: anchor.bottom + MENU_OFFSET,
				maxHeight: MENU_CAP,
				scroll: 0,
			});
		});
});

describe("menu placement · near the bottom (D4)", () => {
	for (const top of [600, 700, 800, 860])
		test(`a grip at y ${top} flips above and never scrolls the page`, () => {
			const anchor = grip(40, top);
			const placed = placeMenu(anchor, MENU, viewport(720));
			expect(placed.side).toBe("top");
			expect(placed.scroll).toBe(0);
			expect(placed.y + Math.min(MENU.height, placed.maxHeight)).toBe(
				anchor.top - MENU_OFFSET,
			);
			expect(placed.y).toBeGreaterThanOrEqual(MENU_PADDING);
		});

	test("a menu that fits neither side takes the larger side and scrolls inside", () => {
		const tall = { width: 208, height: 800 };
		const placed = placeMenu(grip(40, 300), tall, viewport(720));
		const room = 900 - 324 - MENU_OFFSET;
		expect(placed).toMatchObject({
			side: "bottom",
			maxHeight: Math.min(MENU_CAP, room - 2 * MENU_PADDING),
			scroll: 0,
		});
	});

	test("the inside scroll is capped at 360", () => {
		const placed = placeMenu(
			grip(40, 100),
			{ width: 208, height: 900 },
			viewport(1280, 1400),
		);
		expect(placed.maxHeight).toBe(MENU_CAP);
	});
});

describe("menu placement · the 720 edge (12 px collision padding)", () => {
	for (const left of [0, 3, 10, 12])
		test(`a grip at x ${left} keeps the left edge at least 12`, () => {
			const placed = placeMenu(grip(left, 200), MENU, viewport(720));
			expect(placed.x).toBe(Math.max(MENU_PADDING, left));
		});

	for (const x of [600, 700, 715, 719])
		test(`a pointer anchor at x ${x} clamps the right edge to 12 from the window`, () => {
			const placed = placeMenu(pointAnchor(x, 300), MENU, viewport(720));
			expect(placed.x + MENU.width).toBe(720 - MENU_PADDING);
		});

	test("a pointer anchor near the bottom right corner clamps both ways", () => {
		const placed = placeMenu(pointAnchor(715, 890), MENU, viewport(720));
		expect(placed).toMatchObject({
			side: "top",
			x: 720 - MENU_PADDING - MENU.width,
			scroll: 0,
		});
		expect(placed.y + MENU.height).toBe(890 - MENU_OFFSET);
	});

	test("a menu wider than the window starts at the padding", () => {
		const placed = placeMenu(
			grip(40, 200),
			{ width: 760, height: 200 },
			viewport(720),
		);
		expect(placed.x).toBe(MENU_PADDING);
	});
});

describe("menu placement · across 808 (N1)", () => {
	test("the same grip places the menu identically at 807, 808 and 809", () => {
		const placed = [807, 808, 809].map((width) =>
			placeMenu(grip(40, 200), MENU, viewport(width)),
		);
		expect(placed[1]).toEqual(placed[0]);
		expect(placed[2]).toEqual(placed[0]);
	});

	test("a pointer anchor near the right edge keeps 12 px at 807, 808 and 809", () => {
		for (const width of [807, 808, 809]) {
			const placed = placeMenu(
				pointAnchor(width - 20, 200),
				MENU,
				viewport(width),
			);
			expect(placed.x + MENU.width).toBe(width - MENU_PADDING);
		}
	});
});

describe("menu placement · snapped offset", () => {
	for (const bottom of [450, 450.21875, 450.5, 450.99])
		test(`a grip bottom at ${bottom} puts the menu on a whole pixel at least ${MENU_OFFSET} px below`, () => {
			const top = bottom + snappedOffset(bottom);
			expect(Number.isInteger(top)).toBe(true);
			expect(top - bottom).toBeGreaterThanOrEqual(MENU_OFFSET);
			expect(top - bottom).toBeLessThan(MENU_OFFSET + 1);
		});
});
