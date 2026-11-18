import { describe, expect, test } from "bun:test";
import {
	HIT_SIZE,
	center,
	gutterLayout,
	siteMarginAt,
	type GutterOption,
} from "../src/chrome/gutter-layout";
import { marqueeStart } from "../src/chrome/marquee-zone";

const LINE = 200;
const BELOW = LINE + HIT_SIZE;

const layoutOf = (option: GutterOption, frameWidth: number) =>
	gutterLayout({ frameWidth, siteMargin: siteMarginAt(frameWidth), option });

const CASES = (["A", "B", "C"] as const).flatMap((option) =>
	[720, 1280].map((width) => [option, width] as const),
);

describe("marquee start zones", () => {
	for (const [option, width] of CASES)
		describe(`${option} at ${width}`, () => {
			const layout = layoutOf(option, width);
			const hovered = { gripLineY: LINE };
			const textEnd = layout.textX + layout.columnWidth;

			test("the strip left of the handle starts one", () => {
				const x = layout.hitBoxes[0].from / 2;
				expect(marqueeStart({ x, y: LINE }, layout, hovered)).toBe(true);
			});

			test("the handle's hit boxes on the hovered first line refuse it", () => {
				for (const box of layout.hitBoxes)
					for (const x of [box.from, center(box), box.to - 0.5])
						expect(marqueeStart({ x, y: LINE }, layout, hovered)).toBe(false);
			});

			test("below the first line the gutter starts one and text refuses it", () => {
				const x = center(layout.grip);
				const inGutter = layout.grip.to <= layout.textX;
				expect(marqueeStart({ x, y: BELOW }, layout, hovered)).toBe(inGutter);
			});

			test("the text column refuses it", () => {
				for (const x of [layout.textX, layout.textX + 1, textEnd - 1])
					expect(marqueeStart({ x, y: BELOW }, layout)).toBe(false);
			});

			test("the right margin starts one", () => {
				const x = center(layout.marquee.margin);
				expect(marqueeStart({ x, y: LINE }, layout, hovered)).toBe(true);
			});

			test("a gap between blocks starts one only where the option allows it", () => {
				const x = layout.textX + layout.columnWidth / 2;
				expect(
					marqueeStart({ x, y: BELOW }, layout, { betweenBlocks: true }),
				).toBe(option !== "B");
			});
		});
});

describe("marquee start zones · the contract's points (option B at 720)", () => {
	const layout = gutterLayout({
		frameWidth: 720,
		siteMargin: siteMarginAt(720),
	});
	const left = center(layout.marquee.gutter);
	const right = center(layout.marquee.margin);

	test("the left point is clear of the grip beside a second line", () => {
		expect(
			marqueeStart({ x: left, y: BELOW }, layout, { gripLineY: LINE }),
		).toBe(true);
		expect(
			marqueeStart({ x: left, y: LINE }, layout, { gripLineY: LINE }),
		).toBe(false);
	});

	test("with no hovered block the whole gutter starts one", () => {
		expect(marqueeStart({ x: left, y: LINE }, layout)).toBe(true);
	});

	test("the right point starts one on any line", () => {
		expect(
			marqueeStart({ x: right, y: LINE }, layout, { gripLineY: LINE }),
		).toBe(true);
	});
});
