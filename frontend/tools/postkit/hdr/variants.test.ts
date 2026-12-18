import { describe, expect, test } from "bun:test";
import { srcsetOf, variantBase, variantsOf } from "$lib/hdr/variants";

const root = "/Users/me/blog/frontend";

describe("variant naming", () => {
	test("maps name-<width>w.avif back to name.avif", () => {
		expect(variantBase("/src/content/blog/a/photo-1360w.avif")).toBe(
			"/src/content/blog/a/photo.avif",
		);
		expect(variantBase("/src/content/blog/a/3f9c2e01d4b5a6c7-720w.avif")).toBe(
			"/src/content/blog/a/3f9c2e01d4b5a6c7.avif",
		);
	});

	test("rejects names that only look numeric", () => {
		expect(variantBase("/src/a/photo-2024.avif")).toBeNull();
		expect(variantBase("/src/a/photo-0w.avif")).toBeNull();
		expect(variantBase("/src/a/photo-1360w.webp")).toBeNull();
	});

	test("picks only siblings of the same base file", () => {
		const modules = {
			"/src/content/blog/a/photo-1360w.avif": "a-1360",
			"/src/content/blog/a/photo-720w.avif": "a-720",
			"/src/content/blog/b/photo-720w.avif": "b-720",
			"/src/content/blog/a/other-photo-720w.avif": "other",
		};
		expect(
			variantsOf(`${root}/src/content/blog/a/photo.avif`, modules).sort(),
		).toEqual(["a-1360", "a-720"]);
	});
});

describe("srcsetOf", () => {
	const original = {
		src: "/_astro/photo.AAAA.avif",
		width: 2720,
		height: 1813,
	};

	test("serves the single original with a w descriptor", () => {
		expect(srcsetOf(original, [])).toBe("/_astro/photo.AAAA.avif 2720w");
	});

	test("orders smaller same-shape variants before the original", () => {
		const variants = [
			{ src: "/_astro/photo-1360w.BBBB.avif", width: 1360, height: 906 },
			{ src: "/_astro/photo-720w.CCCC.avif", width: 720, height: 480 },
		];
		expect(srcsetOf(original, variants)).toBe(
			"/_astro/photo-720w.CCCC.avif 720w, /_astro/photo-1360w.BBBB.avif 1360w, /_astro/photo.AAAA.avif 2720w",
		);
	});

	test("drops variants that are not smaller or change the aspect ratio", () => {
		const variants = [
			{ src: "/_astro/big.avif", width: 4000, height: 2666 },
			{ src: "/_astro/square.avif", width: 1000, height: 1000 },
		];
		expect(srcsetOf(original, variants)).toBe("/_astro/photo.AAAA.avif 2720w");
	});
});
