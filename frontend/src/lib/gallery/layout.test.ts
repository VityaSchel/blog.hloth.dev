import { describe, expect, test } from "bun:test";
import {
	GALLERY_COLUMN,
	GALLERY_LAYOUTS,
	GALLERY_ROW_MAX,
	galleryLayouts,
	layoutGallery,
	leafShares,
	MAX_PER_ROW,
	tallestBand,
	type GalleryLayoutName,
	type GalleryNode,
} from "./layout";

type Split = Extract<GalleryNode, { children: unknown }>;

const leaves = (node: GalleryNode): number[] =>
	"index" in node ? [node.index] : node.children.flatMap(leaves);

const splits = (node: GalleryNode): Split[] =>
	"index" in node ? [] : [node, ...node.children.flatMap(splits)];

const PORTRAIT = 3 / 4;
const LANDSCAPE = 4 / 3;
const WIDE = 16 / 9;
const PHONE = 9 / 16;
const PHONE_COLUMN = 312;

const seeded = (seed: number) => () => {
	seed = (seed * 16807) % 2147483647;
	return seed / 2147483647;
};

const randomRatios = (count: number, seed: number) => {
	const random = seeded(seed);
	return Array.from({ length: count }, () => 0.4 + random() * 2.6);
};

const counts = (last: number, first = 1) =>
	Array.from({ length: last - first + 1 }, (_, i) => first + i);

const geometry = (
	ratios: number[],
	layout?: GalleryLayoutName,
	column = GALLERY_COLUMN,
) => {
	const result = layoutGallery(ratios, layout)!;
	const cap = (GALLERY_ROW_MAX * result.ratio) / result.band;
	const width = Math.min(column, (cap * column) / GALLERY_COLUMN);
	const height = width / result.ratio;
	const cells = [...leafShares(result.root)]
		.sort(([a], [b]) => a - b)
		.map(([, share]) => ({
			width: share.width * width,
			height: share.height * height,
		}));
	return { root: result.root, width, height, cells };
};

const lines = (root: GalleryNode) =>
	"index" in root || root.direction === "row"
		? [leaves(root)]
		: root.children.map(leaves);

const columnsOf = (root: GalleryNode) => {
	if ("index" in root || root.direction !== "row") {
		throw new Error("expected a row of columns");
	}
	return root.children.map((column) => {
		if ("index" in column || column.direction !== "column") {
			throw new Error("expected a column");
		}
		return column;
	});
};

describe("layoutGallery", () => {
	test("returns null without media", () => {
		expect(layoutGallery([])).toBeNull();
	});

	test("rejects broken ratios", () => {
		expect(() => layoutGallery([1, Number.NaN])).toThrow(RangeError);
		expect(() => layoutGallery([0])).toThrow(RangeError);
	});

	test.each(GALLERY_LAYOUTS)("%s keeps a single image at its ratio", (name) => {
		expect(layoutGallery([PORTRAIT], name)).toEqual({
			ratio: PORTRAIT,
			band: 1,
			root: { index: 0, size: 1 },
		});
	});

	test("lays out justified rows by default", () => {
		const ratios = [PORTRAIT, LANDSCAPE, PORTRAIT, WIDE];
		expect(layoutGallery(ratios)).toEqual(layoutGallery(ratios, "rows"));
	});

	describe.each(GALLERY_LAYOUTS)("%s", (name) => {
		test.each(counts(30))(
			"%i images: every image once, at most four per row, none too tall",
			(count) => {
				const ratios = randomRatios(count, count * 7919);
				const layout = layoutGallery(ratios, name)!;
				expect(leaves(layout.root).sort((a, b) => a - b)).toEqual(
					ratios.map((_, i) => i),
				);
				for (const split of splits(layout.root)) {
					if (split.direction === "row") {
						expect(split.children.length).toBeLessThanOrEqual(MAX_PER_ROW);
					}
					for (const child of split.children) {
						expect(child.size).toBeGreaterThan(0);
					}
				}
				expect(layout.ratio).toBeGreaterThan(0);
				expect(Number.isFinite(layout.ratio)).toBe(true);
				for (const cell of geometry(ratios, name).cells) {
					expect(cell.height).toBeLessThanOrEqual(GALLERY_ROW_MAX + 1e-6);
				}
			},
		);
	});
});

describe("rows", () => {
	test.each([
		["three portraits", Array(3).fill(PORTRAIT)],
		["four portraits", Array(4).fill(PORTRAIT)],
		["six phone shots", Array(6).fill(PHONE)],
		["landscapes around portraits", [LANDSCAPE, PORTRAIT, PORTRAIT, LANDSCAPE]],
		["a wide shot beside a portrait", [WIDE, PORTRAIT]],
		["two landscapes", [LANDSCAPE, LANDSCAPE]],
	])("%s fill the whole column", (_name, ratios) => {
		expect(geometry(ratios, "rows").width).toBeCloseTo(GALLERY_COLUMN, 6);
	});

	test("two portraits narrow to one 600×400 row", () => {
		const { root, width, height } = geometry([PORTRAIT, PORTRAIT], "rows");
		expect(lines(root)).toEqual([[0, 1]]);
		expect(width).toBeCloseTo(600, 6);
		expect(height).toBeCloseTo(400, 6);
	});

	test("an album narrows only as far as its tallest row needs", () => {
		const { root, width, cells } = geometry(Array(5).fill(PORTRAIT), "rows");
		expect(lines(root)).toEqual([
			[0, 1],
			[2, 3, 4],
		]);
		expect(width).toBeCloseTo(600, 6);
		expect(Math.max(...cells.map((cell) => cell.height))).toBeCloseTo(400, 6);
	});

	test("keeps the author's order, left to right and top to bottom", () => {
		const ratios = randomRatios(17, 31);
		expect(lines(layoutGallery(ratios, "rows")!.root).flat()).toEqual(
			ratios.map((_, i) => i),
		);
	});

	test("each row shares one height and widths follow the ratios", () => {
		const ratios = [WIDE, PORTRAIT, LANDSCAPE, PORTRAIT, PORTRAIT, LANDSCAPE];
		const { root, cells } = geometry(ratios, "rows");
		for (const line of lines(root)) {
			const heights = line.map((index) => cells[index]!.height);
			for (const height of heights) expect(height).toBeCloseTo(heights[0]!, 6);
			for (const index of line) {
				const { width, height } = cells[index]!;
				expect(width / height).toBeCloseTo(ratios[index]!, 6);
			}
		}
	});

	test("mixed shapes share rows instead of a big picture beside a column", () => {
		const ratios = [LANDSCAPE, PORTRAIT, PORTRAIT, LANDSCAPE];
		const { root } = geometry(ratios, "rows");
		expect(lines(root)).toEqual([
			[0, 1],
			[2, 3],
		]);
		expect(
			splits(root).filter((split) => split.direction === "column"),
		).toEqual([root as Split]);
	});

	test("crops extreme ratios to between 2:3 and 2.75:1", () => {
		const { cells } = geometry([0.3, PORTRAIT, 6], "rows");
		expect(cells[0]!.width / cells[0]!.height).toBeCloseTo(2 / 3, 6);
		expect(cells[2]!.width / cells[2]!.height).toBeCloseTo(2.75, 6);
	});

	test("puts up to four portraits in a row", () => {
		const four = layoutGallery(Array(4).fill(PORTRAIT), "rows")!;
		expect(lines(four.root)).toEqual([[0, 1, 2, 3]]);
		const eight = layoutGallery(Array(8).fill(PORTRAIT), "rows")!;
		expect(lines(eight.root)).toEqual([
			[0, 1, 2, 3],
			[4, 5, 6, 7],
		]);
	});

	test.each<[string, number[]]>([
		...counts(12, 2).flatMap((count): [string, number[]][] => [
			[`${count} portraits`, Array(count).fill(PORTRAIT)],
			[`${count} landscapes`, Array(count).fill(LANDSCAPE)],
			[`${count} phone shots`, Array(count).fill(PHONE)],
		]),
		["a landscape among portraits", [PORTRAIT, PORTRAIT, LANDSCAPE, PORTRAIT]],
		["landscapes around portraits", [LANDSCAPE, PORTRAIT, PORTRAIT, LANDSCAPE]],
		["twelve mixed", [...Array(8).fill(PORTRAIT), 0.47, PORTRAIT, PHONE, WIDE]],
	])("%s: no cell narrower than 60 px on a 360 px screen", (_name, ratios) => {
		const { cells } = geometry(ratios, "rows", PHONE_COLUMN);
		const narrowest = Math.min(...cells.map((cell) => cell.width));
		expect(narrowest).toBeGreaterThanOrEqual(60);
	});

	test("keeps full-width rows near the target height", () => {
		for (const cell of geometry(Array(4).fill(LANDSCAPE), "rows").cells) {
			expect(cell.height).toBeCloseTo(255, 0);
		}
	});

	test("prefers rows that fit the screen over taller ones", () => {
		const ratios = [
			LANDSCAPE,
			LANDSCAPE,
			PHONE,
			PORTRAIT,
			PORTRAIT,
			PORTRAIT,
			PORTRAIT,
			PHONE,
			1.94,
			PORTRAIT,
		];
		const { width, height } = geometry(ratios, "rows");
		expect(width).toBeCloseTo(GALLERY_COLUMN, 6);
		expect(height).toBeLessThanOrEqual(720);
	});

	test("more than ten items form one run of full-width rows", () => {
		const ratios = counts(23).map((i) => (i % 4 ? PORTRAIT : LANDSCAPE));
		const { root, width } = geometry(ratios, "rows");
		expect(width).toBeCloseTo(GALLERY_COLUMN, 6);
		expect(lines(root).flat()).toEqual(ratios.map((_, i) => i));
		for (const line of lines(root)) {
			expect(line.length).toBeGreaterThanOrEqual(2);
			expect(line.length).toBeLessThanOrEqual(MAX_PER_ROW);
		}
	});
});

describe("featured", () => {
	test("stacks two similar wide images", () => {
		const layout = layoutGallery([WIDE, WIDE], "featured")!;
		expect(layout.root).toMatchObject({ direction: "column" });
		expect(layout.ratio).toBeCloseTo(1, 5);
	});

	test("puts two portraits side by side", () => {
		const layout = layoutGallery([PORTRAIT, PORTRAIT], "featured")!;
		expect(layout.root).toMatchObject({ direction: "row" });
		expect(leaves(layout.root)).toEqual([0, 1]);
	});

	test("puts a narrow first image left of the other two", () => {
		const ratios = [PORTRAIT, LANDSCAPE, LANDSCAPE];
		expect(layoutGallery(ratios, "featured")!.root).toMatchObject({
			direction: "row",
			children: [{ index: 0 }, { direction: "column" }],
		});
	});

	test("puts a wide first image above three others", () => {
		const ratios = [WIDE, PORTRAIT, PORTRAIT, PORTRAIT];
		expect(layoutGallery(ratios, "featured")!.root).toMatchObject({
			direction: "column",
			children: [{ index: 0 }, { direction: "row" }],
		});
	});

	test("five portraits: the first one large beside the other four", () => {
		const ratios = Array(5).fill(PORTRAIT);
		const { root, cells, width, height } = geometry(ratios, "featured");
		expect(root).toMatchObject({
			direction: "row",
			children: [{ index: 0 }, { direction: "column" }],
		});
		const [hero, ...rest] = cells;
		for (const cell of rest) expect(cell.height).toBeLessThan(hero!.height);
		expect(width).toBeCloseTo(600, 6);
		expect(height).toBeCloseTo(400, 6);
	});

	test("a wide first picture takes its own row above justified rows", () => {
		const ratios = [2.4, ...Array(6).fill(PORTRAIT)];
		const { root, width } = geometry(ratios, "featured");
		expect(root).toMatchObject({
			direction: "column",
			children: [{ index: 0 }, { direction: "row" }, { direction: "row" }],
		});
		expect(width).toBeCloseTo(GALLERY_COLUMN, 6);
	});

	test.each([5, 6, 7, 8, 9, 10, 14, 23])(
		"%i portraits: the first picture is the largest, the rest keep order",
		(count) => {
			const { root, cells } = geometry(Array(count).fill(PORTRAIT), "featured");
			const [hero, ...rest] = cells.map((cell) => cell.width * cell.height);
			expect(hero).toBeGreaterThan(Math.max(...rest));
			expect(leaves(root)).toEqual(counts(count - 1, 0));
		},
	);
});

describe("columns", () => {
	test("places each picture in order into the shortest column", () => {
		const ratios = [
			PORTRAIT,
			LANDSCAPE,
			PHONE,
			LANDSCAPE,
			WIDE,
			PORTRAIT,
			LANDSCAPE,
		];
		const columns = columnsOf(layoutGallery(ratios, "columns")!.root);
		const heights = columns.map(() => 0);
		const expected = columns.map((): number[] => []);
		for (const [index, ratio] of ratios.entries()) {
			const shortest = heights.indexOf(Math.min(...heights));
			heights[shortest]! += 1 / ratio;
			expected[shortest]!.push(index);
		}
		expect(columns.map(leaves)).toEqual(expected);
	});

	test.each([3, 4, 5, 6, 8, 10, 15])(
		"%i images: two or three columns of equal width",
		(count) => {
			const root = layoutGallery(randomRatios(count, count), "columns")!.root;
			const columns = columnsOf(root);
			expect([2, 3]).toContain(columns.length);
			for (const column of columns) {
				expect(column.size).toBeCloseTo(columns[0]!.size, 10);
			}
		},
	);

	test("shows whole pictures, even extreme ones", () => {
		const ratios = [0.3, PORTRAIT, 6, LANDSCAPE, PHONE, 1];
		const { root, cells } = geometry(ratios, "columns");
		for (const column of columnsOf(root)) {
			for (const index of leaves(column)) {
				const { width, height } = cells[index]!;
				const ratio = ratios[index]!;
				if (column.fill === undefined) {
					expect(width / height).toBeLessThanOrEqual(ratio + 1e-9);
					expect(width / height).toBeGreaterThan(ratio * 0.9);
				} else {
					expect(width / height).toBeCloseTo(ratio, 6);
				}
			}
		}
	});

	test("shorter columns end early instead of stretching", () => {
		const root = layoutGallery(Array(5).fill(PORTRAIT), "columns")!.root;
		const fills = columnsOf(root).map((column) => column.fill ?? 1);
		expect(Math.max(...fills)).toBe(1);
		expect(Math.min(...fills)).toBeCloseTo(0.5, 6);
	});

	test("no picture grows taller than the row cap", () => {
		const { cells } = geometry(Array(4).fill(PHONE), "columns");
		const tallest = Math.max(...cells.map((cell) => cell.height));
		expect(tallest).toBeCloseTo(GALLERY_ROW_MAX, 6);
	});

	test("fewer than three items fall back to rows", () => {
		expect(layoutGallery([PORTRAIT, WIDE], "columns")).toEqual(
			layoutGallery([PORTRAIT, WIDE], "rows"),
		);
	});
});

describe("galleryLayouts", () => {
	test.each([
		[0, []],
		[1, []],
		[2, ["featured"]],
		[3, ["featured", "columns"]],
		[12, ["featured", "columns"]],
	])("%i items: %p differ from rows", (count, layouts) => {
		expect(galleryLayouts(count)).toEqual(layouts as GalleryLayoutName[]);
	});
});

describe("tallestBand", () => {
	test("a single image or a single row is one band", () => {
		expect(tallestBand(layoutGallery([PORTRAIT])!.root)).toBe(1);
		expect(tallestBand(layoutGallery([PORTRAIT, PORTRAIT])!.root)).toBe(1);
		const ratios = [PORTRAIT, LANDSCAPE, LANDSCAPE];
		expect(tallestBand(layoutGallery(ratios, "featured")!.root)).toBe(1);
	});

	test("a wide image above three others is split by height", () => {
		const ratios = [WIDE, PORTRAIT, PORTRAIT, PORTRAIT];
		const root = layoutGallery(ratios, "featured")!.root;
		if ("index" in root) throw new Error("expected a split");
		const [head, tail] = root.children.map((child) => child.size);
		expect(tallestBand(root)).toBeCloseTo(
			Math.max(head!, tail!) / (head! + tail!),
			10,
		);
	});

	describe.each(GALLERY_LAYOUTS)("%s", (name) => {
		test.each(counts(30))(
			"%i images: the band is a share of the album",
			(count) => {
				const ratios = randomRatios(count, count * 104729);
				const { band } = layoutGallery(ratios, name)!;
				expect(band).toBeGreaterThan(0);
				expect(band).toBeLessThanOrEqual(1);
			},
		);
	});
});

describe("leafShares", () => {
	test("a single image fills the album", () => {
		expect(leafShares(layoutGallery([PORTRAIT])!.root).get(0)).toEqual({
			width: 1,
			height: 1,
		});
	});

	test("two portraits side by side each take half the width", () => {
		const shares = leafShares(layoutGallery([PORTRAIT, PORTRAIT])!.root);
		expect(shares.get(0)!.height).toBe(1);
		expect(shares.get(0)!.width + shares.get(1)!.width).toBeCloseTo(1, 10);
	});

	describe.each(["rows", "featured"] as const)("%s", (name) => {
		test.each(counts(30))(
			"%i images: cells cover the whole album exactly once",
			(count) => {
				const ratios = randomRatios(count, count * 1299709);
				const shares = leafShares(layoutGallery(ratios, name)!.root);
				expect([...shares.keys()].sort((a, b) => a - b)).toEqual(
					ratios.map((_, i) => i),
				);
				const area = [...shares.values()].reduce(
					(total, share) => total + share.width * share.height,
					0,
				);
				expect(area).toBeCloseTo(1, 10);
			},
		);
	});

	test.each(counts(30, 3))(
		"columns, %i images: cells stay inside the album",
		(count) => {
			const ratios = randomRatios(count, count * 1299709);
			const shares = leafShares(layoutGallery(ratios, "columns")!.root);
			const area = [...shares.values()].reduce(
				(total, share) => total + share.width * share.height,
				0,
			);
			expect(area).toBeGreaterThan(0.5);
			expect(area).toBeLessThanOrEqual(1 + 1e-10);
		},
	);
});
