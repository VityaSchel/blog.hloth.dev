import { describe, expect, test } from "bun:test";
import {
	readFrontmatter,
	setFrontmatterField,
} from "blog.hloth.dev-editor/src/mdx-doc/frontmatter";
import { parseMdx } from "blog.hloth.dev-editor/src/mdx-doc/processor";
import { posts } from "../corpus";

const sample = `title: "Moreof.me — one link"
excerpt: "For the past 4 months"
category: "project"
readTime: 40
banner: "./banner.avif"
createdAt: "2025-02-17T08:51:27+00:00"`;

describe("frontmatter editing is surgical", () => {
	test("changing one field leaves every other line byte-identical", () => {
		const next = setFrontmatterField(sample, "readTime", 42);
		const before = sample.split("\n");
		const after = next.split("\n");
		expect(after.length).toBe(before.length);
		for (let line = 0; line < before.length; line += 1)
			if (line !== 3) expect(after[line]).toBe(before[line]);
		expect(after[3]).toBe("readTime: 42");
	});

	test("strings are quoted and escaped", () => {
		expect(setFrontmatterField(sample, "title", 'He said "hi"')).toContain(
			'title: "He said \\"hi\\""',
		);
	});

	test("a missing field is appended", () => {
		expect(setFrontmatterField(sample, "locale", "ru")).toEndWith(
			'\nlocale: "ru"',
		);
	});

	test("an emptied optional field is removed", () => {
		const next = setFrontmatterField(sample, "banner", undefined);
		expect(next).not.toContain("banner:");
		expect(next).toContain("readTime: 40");
	});

	test("unrelated fields survive a round of edits", () => {
		let next = sample;
		for (const [key, value] of [
			["title", "New title"],
			["readTime", 7],
			["category", "tutorial"],
		] as const)
			next = setFrontmatterField(next, key, value);
		const fields = readFrontmatter(next);
		expect(fields.title).toBe("New title");
		expect(fields.readTime).toBe(7);
		expect(fields.category).toBe("tutorial");
		expect(fields.excerpt).toBe("For the past 4 months");
		expect(fields.createdAt).toBe("2025-02-17T08:51:27+00:00");
	});
});

describe("every post's frontmatter parses and re-emits", () => {
	test.each(posts().map((post) => [post.slug, post] as const))(
		"%s",
		(_slug, post) => {
			const tree = parseMdx(post.source);
			const yaml = tree.children.find((node) => node.type === "yaml");
			expect(yaml).toBeDefined();
			const raw = (yaml as { value: string }).value;
			const fields = readFrontmatter(raw);
			expect(typeof fields).toBe("object");
			expect(setFrontmatterField(raw, "title", String(fields.title))).toContain(
				"title:",
			);
		},
	);
});
