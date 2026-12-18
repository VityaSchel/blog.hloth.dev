import { describe, expect, test } from "bun:test";
import {
	GUTTER_OPTION,
	gutterLayout,
	siteMarginAt,
} from "../src/chrome/gutter-layout";

const MIN_EDGE = 8;
const GRIP = 24;
const GAP = 6;
const HIT = 32;
const NARROW_TEXT_X = 40;

const WIDTHS = [700, 720, 800, 807, 808, 820, 1280, 1600];

const built = (frameWidth: number) =>
	gutterLayout({ frameWidth, siteMargin: siteMarginAt(frameWidth) });

const everyWidth = Array.from({ length: 1600 - 640 + 1 }, (_, i) => 640 + i);

describe("gutter geometry · the built option", () => {
	test("the editor builds the chosen option", () => {
		expect(built(720).option).toBe(GUTTER_OPTION);
	});

	for (const width of WIDTHS)
		test(`at ${width} the grip keeps ${MIN_EDGE} from the edge, is ${GRIP} wide and ${GAP} from the text`, () => {
			const { grip, textX, hitBoxes } = built(width);
			expect(grip.from).toBeGreaterThanOrEqual(MIN_EDGE);
			expect(grip.to - grip.from).toBe(GRIP);
			expect(textX - grip.to).toBe(GAP);
			expect(hitBoxes).toHaveLength(1);
			expect(hitBoxes[0].to - hitBoxes[0].from).toBe(HIT);
			expect(hitBoxes[0].from).toBeGreaterThanOrEqual(0);
		});

	for (const width of WIDTHS)
		test(`at ${width} the column is the site's own width`, () => {
			const { columnWidth } = built(width);
			expect(columnWidth).toBe(width - 2 * siteMarginAt(width));
		});
});

describe("gutter geometry · no jump with the window (N1)", () => {
	test("807, 808 and 809 give the same handle size and gap", () => {
		const sizes = [807, 808, 809].map((width) => {
			const { grip, textX, handle } = built(width);
			return [grip.to - grip.from, handle.to - handle.from, textX - grip.to];
		});
		expect(new Set(sizes.map((size) => size.join()))).toHaveProperty("size", 1);
	});

	test("from 640 to 1600 the handle never changes size, gap or button count", () => {
		const shapes = new Set(
			everyWidth.map((width) => {
				const { grip, textX, plus, handle } = built(width);
				return [
					grip.to - grip.from,
					textX - grip.to,
					plus,
					handle.to - handle.from,
				].join();
			}),
		);
		expect([...shapes]).toEqual([[GRIP, GAP, null, GRIP].join()]);
	});

	test("from 640 to 1600 the grip keeps its edge distance", () => {
		const closest = Math.min(
			...everyWidth.map((width) => built(width).grip.from),
		);
		expect(closest).toBeGreaterThanOrEqual(MIN_EDGE);
	});

	test("the text never sits left of the site's text and moves only where the gutter needs it", () => {
		for (const width of everyWidth) {
			const margin = siteMarginAt(width);
			const { textX, shift } = built(width);
			expect(textX).toBeGreaterThanOrEqual(margin);
			expect(shift > 0).toBe(margin < NARROW_TEXT_X);
			if (shift > 0) expect(textX - NARROW_TEXT_X).toBeWithin(0, 1);
		}
	});
});
