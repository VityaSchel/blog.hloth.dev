import { describe, expect, test } from "bun:test";
import {
	ELLIPSIS,
	endTruncate,
	graphemeLength,
	middleTruncate,
} from "blog.hloth.dev-shared/src/truncate";

const LONG_AVIF =
	"IMG_Supercalifragilisticexpialidocious-unbreakable-identifier-final-v2-hdr.avif";

const surrogateSafe = (text: string) =>
	!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
		text,
	);

describe("middleTruncate", () => {
	test("keeps the start and the extension", () => {
		const short = middleTruncate("IMG_20261018_143522_final-v2.avif", 24);
		expect(short).toBe("IMG_20261018…nal-v2.avif");
		expect(graphemeLength(short)).toBeLessThanOrEqual(24);
		expect(short.endsWith(".avif")).toBe(true);
		expect(short.startsWith("IMG_")).toBe(true);
	});

	test("the 79-character AVIF name from the inventory", () => {
		expect(LONG_AVIF.length).toBe(79);
		for (const max of [24, 32, 48]) {
			const short = middleTruncate(LONG_AVIF, max);
			expect(graphemeLength(short)).toBeLessThanOrEqual(max);
			expect(short.startsWith("IMG_Super")).toBe(true);
			expect(short.endsWith("-hdr.avif")).toBe(true);
			expect(short).toContain(ELLIPSIS);
		}
	});

	test("names without an extension are cut in the middle", () => {
		const short = middleTruncate("a".repeat(20) + "b".repeat(20), 11);
		expect(short).toBe(`aaaaa${ELLIPSIS}bbbbb`);
	});

	test("a leading dot or an overlong suffix is not an extension", () => {
		expect(middleTruncate(".gitignore-long-file-name", 9)).toBe(
			`.git${ELLIPSIS}name`,
		);
		expect(middleTruncate("report.final-version-for-review", 12)).toBe(
			`report${ELLIPSIS}eview`,
		);
	});

	test("names shorter than max are returned as they are", () => {
		expect(middleTruncate("photo.avif", 24)).toBe("photo.avif");
		expect(middleTruncate("exactly-ten", 11)).toBe("exactly-ten");
	});

	test("tiny limits still return something", () => {
		expect(middleTruncate("photo.avif", 1)).toBe(ELLIPSIS);
		expect(graphemeLength(middleTruncate("photo.avif", 3))).toBeLessThanOrEqual(
			3,
		);
	});

	test("never splits a surrogate pair or an emoji cluster", () => {
		const family = "👨‍👩‍👧‍👦";
		const name = `${family.repeat(6)}-trip-${"🏔️".repeat(6)}.heic`;
		for (let max = 4; max < graphemeLength(name); max++) {
			const short = middleTruncate(name, max);
			expect(surrogateSafe(short)).toBe(true);
			expect(graphemeLength(short)).toBeLessThanOrEqual(max);
			const kept = short.split(ELLIPSIS).join("");
			for (const segment of new Intl.Segmenter(undefined, {
				granularity: "grapheme",
			}).segment(kept))
				expect(name).toContain(segment.segment);
		}
	});

	test("combining marks stay with their letter", () => {
		const name = "é".repeat(30) + ".png";
		const short = middleTruncate(name, 12);
		expect(short.startsWith("́")).toBe(false);
		expect(short.split(ELLIPSIS)[1]?.startsWith("́")).toBe(false);
	});
});

describe("endTruncate", () => {
	test("cuts at the end and trims the space before the ellipsis", () => {
		expect(endTruncate("Cancel upload of a very long name", 16)).toBe(
			`Cancel upload o${ELLIPSIS}`,
		);
		expect(endTruncate("abc def ghi", 5)).toBe(`abc${ELLIPSIS}`);
		expect(graphemeLength(endTruncate("x".repeat(300), 60))).toBe(60);
	});

	test("short text is unchanged and emoji stay whole", () => {
		expect(endTruncate("short", 10)).toBe("short");
		expect(surrogateSafe(endTruncate("😀".repeat(10), 4))).toBe(true);
		expect(endTruncate("😀".repeat(10), 4)).toBe(`😀😀😀${ELLIPSIS}`);
	});
});
