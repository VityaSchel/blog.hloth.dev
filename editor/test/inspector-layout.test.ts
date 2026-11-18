import { describe, expect, test } from "bun:test";
import {
	inspectorPlacement,
	revealDelta,
	sheetMaxHeight,
	sideWidth,
	uncoveredTop,
	type Box,
} from "../src/ui/inspector/inspector-layout";

const box = (top: number, height: number, left = 40, right = 712): Box => ({
	top,
	bottom: top + height,
	left,
	right,
});

const at = (
	width: number,
	columnRight: number,
	block: Box,
	extra: { panelHeight?: number; fullBleed?: boolean; height?: number } = {},
) =>
	inspectorPlacement({
		viewport: { width, height: extra.height ?? 900 },
		column: { left: columnRight - 672, right: columnRight },
		block,
		panelHeight: extra.panelHeight,
		fullBleed: extra.fullBleed,
	});

describe("inspectorPlacement: the measured gutter (K13)", () => {
	test.each<[number, number, number | null]>([
		[700, 692, null],
		[720, 712, null],
		[1260, 960, 280],
		[1280, 980, 280],
		[1300, 980, 300],
		[1340, 1000, 320],
		[1600, 1140, 320],
	])(
		"viewport %i with column right %i gives side width %p",
		(width, right, expected) => expect(sideWidth(width, right)).toBe(expected),
	);

	test("720 with column right 712 is the sheet", () =>
		expect(at(720, 712, box(100, 200)).form).toBe("sheet"));

	test("1280 with column right 980 is a 280-px side panel 8 from the column and 12 from the edge", () => {
		const placement = at(1280, 980, box(300, 200), { panelHeight: 400 });
		expect(placement).toMatchObject({
			form: "side",
			width: 280,
			left: 988,
			top: 300,
		});
		if (placement.form !== "side") throw new Error("side");
		expect(1280 - (placement.left + placement.width)).toBe(12);
	});

	test("1600 is a 320-px side panel", () =>
		expect(at(1600, 1140, box(300, 200))).toMatchObject({
			form: "side",
			width: 320,
		}));

	test("a block taller than the viewport clamps the side panel top to 12", () =>
		expect(at(1280, 980, box(-400, 2000), { panelHeight: 500 })).toMatchObject({
			top: 12,
		}));

	test("a block at the page bottom keeps the panel bottom 12 from the edge", () => {
		const placement = at(1280, 980, box(820, 200), { panelHeight: 400 });
		expect(placement).toMatchObject({ top: 900 - 12 - 400 });
	});

	test("the side panel never grows past the window less 24", () =>
		expect(at(1280, 980, box(0, 100), { panelHeight: 2000 })).toMatchObject({
			top: 12,
			maxHeight: 876,
		}));

	test("the sheet is at most half of a 900 viewport", () => {
		expect(sheetMaxHeight(900)).toBe(450);
		expect(at(720, 712, box(100, 200))).toMatchObject({ maxHeight: 450 });
	});

	test("a 440-px block above a 450-px sheet keeps its top 120 px uncovered", () =>
		expect(at(720, 712, box(12, 440), { panelHeight: 450 })).toMatchObject({
			form: "sheet",
			coverage: "top-120",
		}));

	test("a short block fits above the sheet and is not covered", () =>
		expect(at(720, 712, box(100, 200), { panelHeight: 450 })).toMatchObject({
			coverage: "none",
		}));

	test("a full-bleed block at 1280 docks a 280-px side panel over its right edge", () =>
		expect(
			at(1280, 980, box(200, 300, 0, 1280), { fullBleed: true }),
		).toMatchObject({
			form: "side",
			width: 280,
			coverage: "column-part",
		}));
});

describe("revealDelta: the block scrolls into the space above the sheet", () => {
	test("a block already above the sheet does not move", () =>
		expect(
			revealDelta({ viewportHeight: 900, block: box(100, 200), inset: 450 }),
		).toBe(0));

	test("a block under the sheet scrolls up just enough", () =>
		expect(
			revealDelta({ viewportHeight: 900, block: box(500, 200), inset: 450 }),
		).toBe(700 - (900 - 450 - 12)));

	test("a block above the window scrolls down to 12", () =>
		expect(
			revealDelta({ viewportHeight: 900, block: box(-80, 100), inset: 450 }),
		).toBe(-92));

	test("a block taller than the free area aligns its top and keeps 120 px uncovered", () => {
		const block = box(300, 440);
		const delta = revealDelta({ viewportHeight: 900, block, inset: 450 });
		expect(delta).toBe(288);
		const moved = box(block.top - delta, 440);
		expect(uncoveredTop(moved, 900 - 450)).toBeGreaterThanOrEqual(120);
	});

	test("the 40-px peek bar is an inset too", () =>
		expect(
			revealDelta({ viewportHeight: 900, block: box(800, 80), inset: 40 }),
		).toBe(880 - (900 - 40 - 12)));
});
