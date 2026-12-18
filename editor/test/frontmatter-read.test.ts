import { describe, expect, test } from "bun:test";
import { readFrontmatter } from "../src/mdx-doc/frontmatter";
import { headerFields } from "../src/header/fields";

describe("readFrontmatter", () => {
	test("empty input reads as no fields", () => {
		expect(readFrontmatter("")).toEqual({});
	});

	test("whitespace-only input reads as no fields", () => {
		expect(readFrontmatter("  \n\t\n")).toEqual({});
	});

	test("comment-only input reads as no fields", () => {
		expect(readFrontmatter("# draft\n\n  # notes")).toEqual({});
	});

	test("a field after a comment still reads", () => {
		expect(readFrontmatter("# draft\nreadTime: 4")).toEqual({ readTime: 4 });
	});

	test("an unquoted date reads as its ISO string", () => {
		const raw = "createdAt: 2025-02-17T08:51:27+00:00";
		expect(readFrontmatter(raw)).toEqual({
			createdAt: "2025-02-17T08:51:27+00:00",
		});
		expect(headerFields(raw).createdAt).toBe("2025-02-17T08:51:27.000Z");
	});
});
