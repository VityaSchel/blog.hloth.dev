import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { captionInline, captionText } from "../src/mdx-doc/caption-markdown";
import { keepSoftBreaks } from "../src/mdx-doc/soft-breaks";

const shape = (nodes: PmNode[]) =>
	nodes.map((node) =>
		node.isText
			? [node.text, ...node.marks.map((mark) => mark.type.name)]
			: node.type.name,
	);

const paragraphOf = (nodes: PmNode[]) =>
	schema.nodes.paragraph.create(null, nodes);

const roundTrip = (value: string) =>
	captionText(paragraphOf(captionInline(value))).value;

const link = (url: string) => schema.marks.link.create({ url, title: null });

describe("caption Markdown to inline nodes", () => {
	test("a link, bold and italic become marks", () => {
		const nodes = captionInline(
			"At [the market](https://example.org), **hot** _tea_",
		);
		expect(shape(nodes)).toEqual([
			["At "],
			["the market", "link"],
			[", "],
			["hot", "strong"],
			[" "],
			["tea", "emphasis"],
		]);
		expect(nodes[1]!.marks[0]!.attrs.url).toBe("https://example.org");
	});

	test("each line break is a hard break, blank lines included", () => {
		expect(shape(captionInline("one\ntwo"))).toEqual([
			["one"],
			"hardBreak",
			["two"],
		]);
		expect(shape(captionInline("one\n\ntwo"))).toEqual([
			["one"],
			"hardBreak",
			"hardBreak",
			["two"],
		]);
		expect(shape(captionInline("\n one \n"))).toEqual([["one"]]);
	});

	test("block syntax, tags and braces stay literal text", () => {
		for (const text of [
			"# not a heading",
			"- not a list",
			"1. not a list",
			"> not a quote",
			"a < b, {x} and <b>tag</b>",
			"[^1] is not a footnote",
		])
			expect(shape(captionInline(text))).toEqual([[text]]);
	});

	test("an empty or blank field has no nodes", () => {
		expect(captionInline("")).toEqual([]);
		expect(captionInline(" \n\t\n ")).toEqual([]);
	});
});

describe("inline nodes back to the field's Markdown", () => {
	test("what the author types reads back unchanged", () => {
		for (const text of [
			"Seen at [the market](https://example.org)",
			"**bold** and _italic_ and ~~gone~~ and `code`",
			"line one\nline two\n\nline four",
			"# not a heading",
			"AT&T, a_b_c and 2*3*4",
			"https://example.org/path",
			"“Jesus, take me out of here”",
			"+7° 😎🤙",
		])
			expect(roundTrip(text)).toBe(text);
	});

	test("Markdown spelled another way reads back in one spelling", () => {
		expect(roundTrip("*italic* and __bold__")).toBe("_italic_ and **bold**");
		expect(roundTrip("<https://example.org>")).toBe("https://example.org");
		expect(roundTrip("\\# kept")).toBe("# kept");
	});

	test("a soft line break from the file shows as a space", () => {
		const paragraph = paragraphOf([
			schema.text("“Restart Coffee”", [link("https://maps.app.goo.gl/x")]),
			schema.text(", Vilanova i la\nGeltrú"),
		]);
		expect(captionText(paragraph)).toEqual({
			value:
				"[“Restart Coffee”](https://maps.app.goo.gl/x), Vilanova i la Geltrú",
			code: false,
		});
	});

	test("a caption with a component or a footnote is code", () => {
		const paragraph = paragraphOf([
			schema.text("Hi "),
			schema.nodes.footnoteReference.create({ identifier: "1", label: "1" }),
		]);
		expect(captionText(paragraph).code).toBe(true);
		expect(captionText(null)).toEqual({ value: "", code: false });
	});
});

describe("soft line breaks outside the edit stay", () => {
	const before = paragraphOf([
		schema.text("Vilanova i la\nGeltrú, by the\nsea"),
	]);
	const kept = (value: string) =>
		keepSoftBreaks(before, captionInline(value)).map((node) => node.text);

	test("an edit in the middle keeps both wraps around it", () => {
		expect(kept("Vilanova i la Geltru, by the sea")).toEqual([
			"Vilanova i la\nGeltru, by the\nsea",
		]);
	});

	test("an edit of a wrap's own space drops only that wrap", () => {
		expect(kept("Vilanova i la Geltrú, by the-sea")).toEqual([
			"Vilanova i la\nGeltrú, by the-sea",
		]);
	});

	test("a typed line break replaces the wrap", () => {
		const nodes = keepSoftBreaks(
			before,
			captionInline("Vilanova i la\nGeltrú, by the sea"),
		);
		expect(shape(nodes)).toEqual([
			["Vilanova i la"],
			"hardBreak",
			["Geltrú, by the\nsea"],
		]);
	});
});
