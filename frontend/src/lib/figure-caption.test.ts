import { describe, expect, test } from "bun:test";
import { figcaptionAttributes } from "./figure-caption";

const PANORAMA = "in-[.panorama]:px-[max(var(--m),calc(50cqw-var(--w)/2))]";

describe("figcaptionAttributes", () => {
	test("caps a landscape caption at the media's strip width", () => {
		expect(figcaptionAttributes(16 / 9)).toEqual({
			style: "--max-width-px: 680px; --max-width: var(--max-width-px);",
			class: PANORAMA,
		});
		expect(figcaptionAttributes(1.2).style).toBe(
			"--max-width-px: 600px; --max-width: var(--max-width-px);",
		);
	});

	test("lets portrait and filled captions take the whole width", () => {
		expect(figcaptionAttributes(0.75).style).toBe(
			"--max-width-px: 375px; --max-width: 100%;",
		);
		expect(figcaptionAttributes(1.2, true).style).toBe(
			"--max-width-px: 600px; --max-width: 100%;",
		);
		expect(figcaptionAttributes(1.2, undefined).style).toBe(
			"--max-width-px: 600px; --max-width: var(--max-width-px);",
		);
	});

	test("prints widths exactly as the image caption always did", () => {
		for (const ratio of [1 / 3, 0.999, 1, 4 / 3, 1.3601, 2.5]) {
			const legacy = `--max-width-px: ${Math.min(500 * ratio, 680) + "px"}; --max-width: ${ratio < 1 ? "100%" : "var(--max-width-px)"};`;
			expect(figcaptionAttributes(ratio).style).toBe(legacy);
		}
	});
});
