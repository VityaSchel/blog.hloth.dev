import { describe, expect, test } from "bun:test";
import {
	GALLERY_LAYOUTS,
	galleryLayouts,
} from "blog.hloth.dev-shared/src/gallery-layouts";
import {
	galleryLayoutAt,
	layoutChoices,
	layoutLoss,
	layoutNote,
	layoutOf,
	withLayout,
	withoutLayout,
} from "../src/chrome/gallery-layout";
import type { JsxAttribute } from "../src/mdx-doc/attributes";
import { byName, find, loaded } from "./doc-fixture";

const CAPTION: JsxAttribute = { kind: "string", name: "caption", value: "Hi" };
const FEATURED: JsxAttribute = {
	kind: "string",
	name: "layout",
	value: "featured",
};

const reasons = (count: number) =>
	Object.fromEntries(
		layoutChoices(count).map(({ key, reason }) => [key, reason]),
	);

describe("Layout choices follow galleryLayouts", () => {
	test("one picture: only Rows, with a reason on each of the others", () => {
		expect(reasons(1)).toEqual({
			rows: null,
			featured: "Featured needs 2 or more pictures",
			columns: "Columns needs 3 or more pictures",
		});
	});

	test("two pictures: Columns would equal Rows, so it is disabled", () => {
		expect(reasons(2)).toEqual({
			rows: null,
			featured: null,
			columns: "Columns needs 3 or more pictures",
		});
	});

	test.each([3, 4, 12])("%i pictures: every layout is open", (count) => {
		expect(Object.values(reasons(count))).toEqual([null, null, null]);
	});

	test("every layout but rows is reachable, so each reason names a count", () => {
		for (const layout of GALLERY_LAYOUTS.filter((name) => name !== "rows"))
			expect(
				[1, 2, 3, 4, 5].some((count) => galleryLayouts(count).includes(layout)),
			).toBe(true);
	});

	test("labels are Rows, Featured and Columns, in that order", () => {
		expect(layoutChoices(3).map(({ label }) => label)).toEqual([
			"Rows",
			"Featured",
			"Columns",
		]);
	});
});

describe("the description line", () => {
	test("describes the current layout and why the others are off", () => {
		expect(layoutNote("rows", 3)).toBe(
			"Pictures in rows that fill the column.",
		);
		expect(layoutNote("featured", 2)).toBe(
			"The first picture large, the rest beside or below it. Columns needs 3 or more pictures.",
		);
		expect(layoutNote("columns", 5)).toBe(
			"Whole pictures in two or three columns.",
		);
	});

	test("a layout too big for its pictures says it shows as rows", () => {
		expect(layoutNote("columns", 2)).toBe(
			"Columns needs 3 or more pictures, so it shows as rows.",
		);
		expect(layoutNote("featured", 1)).toBe(
			"Featured needs 2 or more pictures, so it shows as rows. Columns needs 3 or more pictures.",
		);
	});
});

describe("the layout attribute", () => {
	test("reads rows when absent or unknown", () => {
		expect(layoutOf([CAPTION])).toBe("rows");
		expect(layoutOf([{ ...FEATURED, value: "grid" }])).toBe("rows");
		expect(layoutOf([CAPTION, FEATURED])).toBe("featured");
	});

	test("is written after the author's attributes and removed for rows", () => {
		expect(withLayout([CAPTION], "featured")).toEqual([CAPTION, FEATURED]);
		expect(withLayout([FEATURED, CAPTION], "columns")).toEqual([
			{ ...FEATURED, value: "columns" },
			CAPTION,
		]);
		expect(withLayout([CAPTION, FEATURED], "rows")).toEqual([CAPTION]);
		expect(withoutLayout([FEATURED, CAPTION])).toEqual([CAPTION]);
	});
});

describe("galleryLayoutAt", () => {
	const source = (layout: string, items: number) =>
		`import a from "./a.avif";\n\n<Gallery${layout}>\n${'\t<Image src={a} alt="" />\n'.repeat(items)}</Gallery>\n`;
	const at = (layout: string, items: number) => {
		const { doc } = loaded(source(layout, items));
		return galleryLayoutAt(doc, find(doc, byName("gallery")));
	};

	test("reads the gallery's layout and counts its items", () => {
		expect(at(' layout="columns"', 4)).toMatchObject({
			layout: "columns",
			note: "Whole pictures in two or three columns.",
		});
		expect(at("", 2)?.choices.map(({ reason }) => reason)).toEqual([
			null,
			null,
			"Columns needs 3 or more pictures",
		]);
	});

	test("is null for anything but a gallery", () => {
		const { doc } = loaded(source("", 2).replaceAll("Gallery", "Carousel"));
		expect(galleryLayoutAt(doc, find(doc, byName("carousel")))).toBeNull();
	});

	test("Display as warns that a carousel drops a layout", () => {
		const { doc } = loaded(source(' layout="featured"', 2));
		expect(layoutLoss(doc.nodeAt(find(doc, byName("gallery")))!)).toBe(
			"A carousel drops the Featured layout.",
		);
		const plain = loaded(source("", 2)).doc;
		expect(
			layoutLoss(plain.nodeAt(find(plain, byName("gallery")))!),
		).toBeNull();
	});
});
