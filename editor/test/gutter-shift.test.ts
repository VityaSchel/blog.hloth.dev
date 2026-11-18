import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	gutterLayout,
	SITE_COLUMN,
	SITE_WIDE_FROM,
	siteMarginAt,
} from "../src/chrome/gutter-layout";

const CSS = readFileSync(
	new URL("../src/styles/chrome.css", import.meta.url),
	"utf8",
);
const REM = 16;

const number = (pattern: RegExp, text = CSS) => {
	const match = text.match(pattern);
	if (!match) throw new Error(`chrome.css lacks ${pattern}`);
	return Number(match[1]);
};

const query = CSS.slice(CSS.indexOf("@container postkit-frame"));
const narrowFrom = number(/@container postkit-frame \(width < ([\d.]+)rem\)/);
const narrowMargin = number(/--m: ([\d.]+)rem/, query);
const wideMargin = number(/\.postkit-content \{\s*--m: ([\d.]+)rem/);
const textX = number(/max\(0px, (\d+)px - max\(var\(--m\)/, query);

const cssMargin = (frameWidth: number) =>
	Math.max(
		(frameWidth < narrowFrom * REM ? narrowMargin : wideMargin) * REM,
		frameWidth / 2 - SITE_COLUMN / 2,
	);

const cssShift = (frameWidth: number) =>
	frameWidth < narrowFrom * REM
		? Math.ceil(Math.max(0, textX - cssMargin(frameWidth)))
		: 0;

const WIDTHS = [
	640, 700, 720, 759, 760, 767, 768, 800, 807, 808, 820, 1280, 1600,
];

describe("gutter shift · chrome.css against gutterLayout", () => {
	test("the frame is a size container and no 808 media query is left", () => {
		expect(CSS).toMatch(
			/\.postkit-frame \{[^}]*container: postkit-frame \/ inline-size/,
		);
		expect(CSS).not.toContain("808px");
		expect(CSS).not.toContain("--postkit-target");
		expect(CSS).not.toMatch(/@media/);
	});

	test("the container query switches where the site switches its margin", () => {
		expect(narrowFrom * REM).toBe(SITE_WIDE_FROM);
	});

	for (const width of WIDTHS)
		test(`at ${width} the CSS margin and shift match the module`, () => {
			const layout = gutterLayout({
				frameWidth: width,
				siteMargin: siteMarginAt(width),
			});
			expect(cssMargin(width)).toBe(siteMarginAt(width));
			expect(cssShift(width)).toBe(layout.shift);
			expect(cssMargin(width) + cssShift(width)).toBe(layout.textX);
		});

	test("full-bleed blocks undo the shift, so they start at the frame edge", () => {
		expect(query).toMatch(
			/\.postkit-content > \.full-bleed \{[^}]*left: calc\(-1 \* var\(--postkit-shift\)\)/,
		);
		for (const width of WIDTHS)
			expect(cssShift(width) - cssShift(width)).toBe(0);
	});
});
