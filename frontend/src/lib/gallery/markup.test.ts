import { describe, expect, test } from "bun:test";
import { load } from "cheerio";
import fixture from "./featured.fixture.json";
import { buildGallery } from "./markup";

const item = (ratio: number) =>
	`<figure style="--aspect-ratio: ${ratio}"><img srcset="a.avif 680w" alt=""></figure>`;

const slot = (ratios: number[]) => ratios.map(item).join("");

const growth = (element: { attr: (name: string) => string | undefined }) =>
	Number(element.attr("style")?.match(/flex-grow: ([\d.]+)/)?.[1]);

describe("buildGallery", () => {
	test.each(
		fixture.map((expected) => [
			expected.ratios.map((ratio) => ratio.toFixed(2)).join(", "),
			expected,
		]),
	)(
		"featured %s: the same markup as before layouts existed",
		(_name, expected) => {
			const { html, ratio, band } = buildGallery(
				slot(expected.ratios),
				"featured",
			);
			expect({ html, ratio, band }).toEqual({
				html: expected.html,
				ratio: expected.ratio,
				band: expected.band,
			});
		},
	);

	test("lays out rows when no layout is given", () => {
		const html = slot([0.75, 1.5, 0.75, 0.75, 1.78]);
		expect(buildGallery(html)).toEqual(buildGallery(html, "rows"));
	});

	test("a ragged column grows its cells by less than its height", () => {
		const { html } = buildGallery(slot(Array(5).fill(0.75)), "columns");
		const $ = load(html, null, false);
		const columns = $(".gallery-row > .gallery-column")
			.toArray()
			.map((column) =>
				$(column)
					.children(".gallery-cell")
					.toArray()
					.reduce((total, cell) => total + growth($(cell)), 0),
			);
		expect(columns).toHaveLength(3);
		expect(Math.max(...columns)).toBeCloseTo(1, 4);
		expect(Math.min(...columns)).toBeCloseTo(0.5, 4);
	});

	test("every layout keeps the cell markup", () => {
		const ratios = [1.33, 0.75, 0.75, 0.56, 1.78, 0.75];
		for (const layout of ["rows", "featured", "columns"] as const) {
			const $ = load(buildGallery(slot(ratios), layout).html, null, false);
			expect($(".gallery-cell")).toHaveLength(ratios.length);
			expect($(".gallery-cell > figure")).toHaveLength(ratios.length);
			expect($(".gallery-cell img[sizes]")).toHaveLength(ratios.length);
		}
	});
});
