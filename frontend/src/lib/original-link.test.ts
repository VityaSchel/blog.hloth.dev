import { describe, expect, test } from "bun:test";
import { originalExtension, originalLink } from "./original-link";

describe("originalLink", () => {
	test("types the link by the emitted file's extension", () => {
		expect(originalLink("/_astro/a-original.B1x2.jpg")).toEqual({
			href: "/_astro/a-original.B1x2.jpg",
			type: "image/jpeg",
		});
		expect(originalLink("/_astro/a-original.B1x2.HEIC").type).toBe(
			"image/heic",
		);
		expect(originalLink("/_astro/a-original.B1x2.dng").type).toBe(
			"image/x-adobe-dng",
		);
	});

	test("downloads only what no browser shows", () => {
		expect(originalLink("/_astro/a-original.B1x2.dng").download).toBe("");
		for (const name of ["a.jpg", "a.png", "a.heic", "a.tiff", "a.avif"])
			expect(originalLink(`/_astro/${name}`)).not.toHaveProperty("download");
	});

	test("reads past dev-server queries and hashes", () => {
		expect(originalExtension("/src/content/x/a-original.png?v=3#top")).toBe(
			"png",
		);
		expect(originalExtension("/@fs/tmp/a-original.webp")).toBe("webp");
	});

	test("leaves an unknown format untyped rather than guessing", () => {
		expect(originalLink("/_astro/a-original.B1x2.cr3")).toEqual({
			href: "/_astro/a-original.B1x2.cr3",
		});
		expect(originalLink("data:image/png;base64,AAAA")).toEqual({
			href: "data:image/png;base64,AAAA",
		});
	});
});
