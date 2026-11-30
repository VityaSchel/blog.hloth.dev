import { describe, expect, test } from "bun:test";
import { SLOT_MARKER } from "blog.hloth.dev-editor/src/nodeviews/adopt.ts";
import { buildGallery } from "../../../src/lib/gallery/markup";

const item = (ratio: string, mark = "") =>
	`<figure${mark}><div class="img-container" style="--aspect-ratio: ${ratio}; aspect-ratio: ${ratio}"><picture><img srcset="a.avif 680w" sizes="100vw"></picture></div><figcaption><p>Caption</p></figcaption></figure>`;

const RATIOS = [
	["2"],
	["2", "0.9"],
	["2", "0.9", "0.56"],
	["0.56", "1.5", "1.5", "0.9"],
	["1", "2", "0.56", "1.5", "0.9", "1.1", "2", "0.7", "1", "1.4", "0.8"],
];

const site = (ratios: string[]) =>
	buildGallery(ratios.map((ratio) => item(ratio)).join("\n"));

const editor = (ratios: string[]) =>
	buildGallery(
		ratios
			.map((ratio, index) => item(ratio, ` data-postkit-item="${index}"`))
			.join("") + SLOT_MARKER,
	);

const unmarked = (html: string) =>
	html.replace(/ data-postkit-item="\d+"/g, "");

describe("the editor asks the site's own Gallery for its grid", () => {
	test.each(RATIOS.map((ratios) => [ratios.length, ratios] as const))(
		"%d items: the same grid, with only the slot outside it",
		(_count, ratios) => {
			const own = editor(ratios);
			const page = site(ratios);
			expect(unmarked(own.html)).toBe(page.html);
			expect([own.ratio, own.band, own.fitsScreen]).toEqual([
				page.ratio,
				page.band,
				page.fitsScreen,
			]);
			expect(page.rest).toBe("");
			expect(own.rest).toBe(SLOT_MARKER);
		},
	);

	test("cells keep the order of the items", () => {
		for (const ratios of RATIOS) {
			const order = [
				...editor(ratios).html.matchAll(/data-postkit-item="(\d+)"/g),
			].map((match) => Number(match[1]));
			expect(order).toEqual(ratios.map((_ratio, index) => index));
		}
	});
});
