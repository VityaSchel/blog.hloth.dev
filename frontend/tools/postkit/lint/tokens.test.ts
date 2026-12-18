import { describe, expect, test } from "bun:test";
import { scanClasses } from "./token-classes";
import { scanCss } from "./token-css";
import { scanSource } from "./token-scan";

const pk = "postkit";

const flagged = (text: string) =>
	scanClasses(text).map(({ rule, value }) => `${rule} ${value}`);

const flaggedCss = (css: string) =>
	scanCss(css).map(({ rule, value }) => `${rule} ${value}`);

describe("token lint: Tailwind classes", () => {
	test("spacing off the 2-px scale fails, on-scale and tokens pass", () => {
		expect(
			flagged(
				`class="p-2.5 px-[10px] gap-5 hover:pt-px -mx-1 gap-[--spacing(2)]"`,
			),
		).toEqual([
			"spacing p-2.5",
			"spacing px-[10px]",
			"spacing gap-5",
			"spacing pt-px",
			"spacing gap-[--spacing(2)]",
		]);
		expect(
			flagged(
				`"p-0 px-0.5 py-1 gap-1.5 m-2 mt-3 gap-x-4 space-y-6 p-8 m-12 mx-auto px-[12px] p-(--${pk}-pad-form) gap-[var(--${pk}-gap-icon)] -ml-2"`,
			),
		).toEqual([]);
	});

	test("radius literals fail, role names and tokens pass", () => {
		expect(
			flagged(
				`"rounded-[3px] rounded-2xl rounded-t-4xl rounded-[min(var(--radius-md),10px)]"`,
			),
		).toEqual([
			"radius rounded-[3px]",
			"radius rounded-2xl",
			"radius rounded-t-4xl",
			"radius rounded-[min(var(--radius-md),10px)]",
		]);
		expect(
			flagged(
				`"rounded rounded-sm rounded-md rounded-lg rounded-xl rounded-full rounded-t-xl rounded-[10px] rounded-(--cell-radius) rounded-[inherit]"`,
			),
		).toEqual([]);
	});

	test("numeric z-index fails, layer tokens pass", () => {
		expect(flagged(`"z-50 -z-10 z-[60] hover:z-0"`)).toEqual([
			"z-index z-50",
			"z-index -z-10",
			"z-index z-[60]",
			"z-index z-0",
		]);
		expect(
			flagged(
				`"z-(--${pk}-z-tooltip) z-[var(--${pk}-z-popover)] z-auto" z-index`,
			),
		).toEqual([]);
	});

	test("palette colors and literals fail, token colors pass", () => {
		expect(
			flagged(
				`"text-red-500 bg-black/10 border-white bg-[#fff] text-[rgb(0_0_0)]" "#a3a3a3"`,
			),
		).toEqual([
			"color text-red-500",
			"color bg-black/10",
			"color border-white",
			"color bg-[#fff]",
			"color text-[rgb(0_0_0)]",
			"color #a3a3a3",
		]);
		expect(
			flagged(
				`"text-muted-foreground bg-${pk}-hover/50 ring-ring text-[color:var(--${pk}-ink)]" {#each items as item} href="#heading" &#123;`,
			),
		).toEqual([]);
	});

	test("arbitrary and responsive chrome type sizes fail", () => {
		expect(flagged(`"text-[11px] text-[13px] md:text-sm text-xs"`)).toEqual([
			"type text-[11px]",
			"type text-[13px]",
			"type md:text-sm",
		]);
	});

	test("identifiers and prose are not classes", () => {
		expect(
			flagged(
				"const gap = item.gap - 1; --postkit-gap-5: 1px; border-radius-p-3 data-z-50 300ms-3",
			),
		).toEqual([]);
	});
});

describe("token lint: CSS", () => {
	test("declarations off the scale fail", () => {
		expect(
			flaggedCss(`.a {
	padding: 5px 8px;
	margin-top: 0.85rem;
	border-radius: 12px;
	z-index: 3;
	color: rgb(0 0 0 / 0.6);
	border: 1px solid red;
	--tint: #1e1e1e;
}`),
		).toEqual([
			"spacing padding: 5px",
			"spacing margin-top: 0.85rem",
			"radius border-radius: 12px",
			"z-index z-index: 3",
			"color color: rgb(0 0 0 / 0.6)",
			"color border: red",
			"color --tint: #1e1e1e",
		]);
	});

	test("tokens, on-scale values and selectors pass", () => {
		expect(
			flaggedCss(`/* padding: 5px */
.a:hover,
.b > .c:focus-visible {
	padding: 4px 0.75rem;
	gap: var(--postkit-gap-icon);
	border-radius: calc(var(--radius-lg) + 4px);
	border-radius: 9999px;
	z-index: var(--postkit-z-chrome);
	color: var(--postkit-ink);
	background: color-mix(in srgb, var(--ring) 14%, transparent);
	mask-image: linear-gradient(#000, transparent);
	&:hover {
		margin: 0 -8px;
	}
}`),
		).toEqual([]);
	});

	test("@apply classes are linted like markup", () => {
		expect(flaggedCss(`.a { @apply px-2.5 z-50; }`)).toEqual([
			"spacing px-2.5",
			"z-index z-50",
		]);
	});
});

describe("token lint: sources", () => {
	test("svelte style blocks are read as CSS and lines are reported", () => {
		const found = scanSource(
			"Row.svelte",
			`<div class="px-3 p-5"></div>\n<style>\n\t.row { z-index: 50; }\n</style>\n`,
		);
		expect(found.map(({ rule, value, line }) => [rule, value, line])).toEqual([
			["spacing", "p-5", 1],
			["z-index", "z-index: 50", 3],
		]);
	});
});
