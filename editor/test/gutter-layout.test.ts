import { describe, expect, test } from "bun:test";
import {
	GUTTER_OPTION,
	center,
	gutterLayout,
	siteMarginAt,
	type GutterOption,
	type Span,
} from "../src/chrome/gutter-layout";

type Pair = [number, number];

const SITE_MARGIN: Record<number, number> = {
	700: 24,
	720: 24,
	800: 60,
	820: 70,
	1280: 300,
	1600: 460,
};

const layoutAt = (option: GutterOption, frameWidth: number) =>
	gutterLayout({ frameWidth, siteMargin: SITE_MARGIN[frameWidth], option });

const pair = ({ from, to }: Span): Pair => [from, to];

const TEXT: [GutterOption, number, number, number, number, number][] = [
	["A", 700, 40, 64, 612, 24],
	["A", 720, 40, 64, 632, 24],
	["A", 800, 4, 64, 676, 60],
	["A", 820, 0, 70, 680, 70],
	["A", 1280, 0, 300, 680, 300],
	["A", 1600, 0, 460, 680, 460],
	["B", 700, 16, 40, 652, 8],
	["B", 720, 16, 40, 672, 8],
	["B", 800, 0, 60, 680, 60],
	["B", 820, 0, 70, 680, 70],
	["B", 1280, 0, 300, 680, 300],
	["B", 1600, 0, 460, 680, 460],
	["C", 700, 0, 24, 652, 24],
	["C", 720, 0, 24, 672, 24],
	["C", 800, 0, 60, 680, 60],
	["C", 820, 0, 70, 680, 70],
	["C", 1280, 0, 300, 680, 300],
	["C", 1600, 0, 460, 680, 460],
];

const HANDLE: [GutterOption, number, Pair | null, Pair, Pair | null, Pair][] = [
	["A", 700, [8, 32], [34, 58], [4, 36], [30, 62]],
	["A", 720, [8, 32], [34, 58], [4, 36], [30, 62]],
	["A", 800, [8, 32], [34, 58], [4, 36], [30, 62]],
	["A", 820, [14, 38], [40, 64], [10, 42], [36, 68]],
	["A", 1280, [244, 268], [270, 294], [240, 272], [266, 298]],
	["A", 1600, [404, 428], [430, 454], [400, 432], [426, 458]],
	["B", 700, null, [10, 34], null, [6, 38]],
	["B", 720, null, [10, 34], null, [6, 38]],
	["B", 800, null, [30, 54], null, [26, 58]],
	["B", 820, null, [40, 64], null, [36, 68]],
	["B", 1280, null, [270, 294], null, [266, 298]],
	["B", 1600, null, [430, 454], null, [426, 458]],
	["C", 700, [24, 48], [50, 74], [20, 52], [46, 78]],
	["C", 720, [24, 48], [50, 74], [20, 52], [46, 78]],
	["C", 800, [60, 84], [86, 110], [56, 88], [82, 114]],
	["C", 820, [70, 94], [96, 120], [66, 98], [92, 124]],
	["C", 1280, [300, 324], [326, 350], [296, 328], [322, 354]],
	["C", 1600, [460, 484], [486, 510], [456, 488], [482, 514]],
];

const MARQUEE: [GutterOption, number, Pair, Pair][] = [
	["A", 700, [0, 64], [676, 700]],
	["A", 720, [0, 64], [696, 720]],
	["A", 800, [0, 64], [740, 800]],
	["A", 820, [0, 70], [750, 820]],
	["A", 1280, [0, 300], [980, 1280]],
	["A", 1600, [0, 460], [1140, 1600]],
	["B", 700, [0, 40], [692, 700]],
	["B", 720, [0, 40], [712, 720]],
	["B", 800, [0, 60], [740, 800]],
	["B", 820, [0, 70], [750, 820]],
	["B", 1280, [0, 300], [980, 1280]],
	["B", 1600, [0, 460], [1140, 1600]],
	["C", 700, [0, 24], [676, 700]],
	["C", 720, [0, 24], [696, 720]],
	["C", 800, [0, 60], [740, 800]],
	["C", 820, [0, 70], [750, 820]],
	["C", 1280, [0, 300], [980, 1280]],
	["C", 1600, [0, 460], [1140, 1600]],
];

describe("gutter layout · the chosen option", () => {
	test("GUTTER_OPTION is B, the author's answer", () => {
		expect(GUTTER_OPTION).toBe("B");
	});

	test("without an option the layout is option B", () => {
		expect(gutterLayout({ frameWidth: 720, siteMargin: 24 })).toEqual(
			layoutAt("B", 720),
		);
	});
});

describe("gutter layout · the site's margin", () => {
	for (const [width, margin] of Object.entries(SITE_MARGIN))
		test(`at ${width} the site's text starts at ${margin}`, () => {
			expect(siteMarginAt(Number(width))).toBe(margin);
		});

	test("the site's margin is 24 below 768 and 48 from 768 until the column centers", () => {
		expect(siteMarginAt(767)).toBe(43.5);
		expect(siteMarginAt(760)).toBe(40);
		expect(siteMarginAt(740)).toBe(30);
		expect(siteMarginAt(728)).toBe(24);
		expect(siteMarginAt(768)).toBe(48);
		expect(siteMarginAt(776)).toBe(48);
	});
});

describe("gutter layout · text x and column", () => {
	for (const [option, width, shift, textX, column, right] of TEXT)
		test(`${option} at ${width}: text ${textX}, column ${column}`, () => {
			const layout = layoutAt(option, width);
			expect(layout.shift).toBe(shift);
			expect(layout.textX).toBe(textX);
			expect(layout.columnWidth).toBe(column);
			expect(layout.rightMargin).toBe(right);
		});
});

describe("gutter layout · handle x and hit boxes", () => {
	for (const [option, width, plus, grip, plusHit, gripHit] of HANDLE)
		test(`${option} at ${width}: grip ${grip.join(" to ")}`, () => {
			const layout = layoutAt(option, width);
			expect(layout.plus && pair(layout.plus)).toEqual(plus);
			expect(pair(layout.grip)).toEqual(grip);
			expect(pair(layout.handle)).toEqual([plus?.[0] ?? grip[0], grip[1]]);
			expect(layout.hitBoxes.map(pair)).toEqual(
				plusHit ? [plusHit, gripHit] : [gripHit],
			);
		});
});

describe("gutter layout · marquee start zones", () => {
	for (const [option, width, gutter, margin] of MARQUEE)
		test(`${option} at ${width}: gutter ${gutter[1]}, margin from ${margin[0]}`, () => {
			const { marquee, hitBoxes } = layoutAt(option, width);
			expect(pair(marquee.gutter)).toEqual(gutter);
			expect(pair(marquee.margin)).toEqual(margin);
			expect(marquee.refusedOnFirstLine).toEqual(hitBoxes);
		});

	test("B at 720 starts the contract's marquees at x 20 and x 716", () => {
		const { marquee } = layoutAt("B", 720);
		expect(center(marquee.gutter)).toBe(20);
		expect(center(marquee.margin)).toBe(716);
	});
});
