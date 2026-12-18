import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Link } from "mdast";
import { loaded, textPos } from "./doc-fixture";
import { schema } from "../src/mdx-doc/schema";
import { parseMdx } from "../src/mdx-doc/processor";
import { serializeBlock, serializeDoc } from "../src/mdx-doc/serialize";
import { linkPaste } from "../src/chrome/paste-url";

const TIMED = "https://www.youtube.com/watch?v=vD4HWD_IQrA&t=10s";

const linked = (url: string, text = url) =>
	schema.nodes.paragraph.create(null, [
		schema.text("see "),
		schema.text(text, [schema.marks.link.create({ url, title: null })]),
		schema.text(" now"),
	]);

const readBack = (markdown: string) => {
	const links: Link[] = [];
	const walk = (node: { type: string; children?: unknown[] }) => {
		if (node.type === "link") links.push(node as Link);
		for (const child of node.children ?? []) walk(child as typeof node);
	};
	walk(parseMdx(markdown));
	return links.map((link) => [
		link.url,
		link.children
			.map((child) => ("value" in child ? child.value : ""))
			.join(""),
	]);
};

const written = (url: string, text = url) => {
	const markdown = serializeBlock(linked(url, text));
	expect(readBack(markdown)).toEqual([[url, text]]);
	return markdown;
};

describe("a link is written the way the posts write it", () => {
	test("a pasted URL mid-sentence has no escapes in its text or target", () => {
		const { baseline, doc } = loaded("Itatur? Quiatae cullecum rem.\n");
		const at = textPos(doc, "Quiatae ") + "Quiatae ".length;
		const state = EditorState.create({
			doc,
			selection: TextSelection.create(doc, at),
		});
		const next = state.apply(linkPaste(state, TIMED)!);
		expect(serializeDoc(next.doc, baseline)).toBe(
			`Itatur? Quiatae [${TIMED}](${TIMED})cullecum rem.\n`,
		);
	});

	test.each([
		["https://www.youtube.com/watch?v=RVnxF3j3N8U&t=476s", "Svelted"],
		["https://en.wikipedia.org/wiki/Svelte_(software)", "Svelte"],
		["https://a.org/{x}*y*_z_~w~`v`", "odd"],
	])("the target %s is written raw", (url, text) =>
		expect(written(url, text)).toBe(`see [${text}](${url}) now`),
	);

	test.each([
		["https://a.org/x)", "see [a](https://a.org/x\\)) now"],
		["https://a.org/a b", "see [a](<https://a.org/a b>) now"],
		["https://a.org/?a=1&amp;b=2", "see [a](https://a.org/?a=1\\&amp;b=2) now"],
		["https://a.org/<x", "see [a](https://a.org/\\<x) now"],
		["https://a.org/\\_x", "see [a](https://a.org/\\\\_x) now"],
	])("the target %s keeps the escape it needs", (url, markdown) => {
		const written = serializeBlock(linked(url, "a"));
		expect(written).toBe(markdown);
		expect(readBack(written)).toEqual([[url, "a"]]);
	});

	test.each([
		["https://a.org/*x*", "see [https://a.org/\\*x\\*](https://a.org/*x*) now"],
		["https://a.org/[x]", "see [https://a.org/\\[x\\]](https://a.org/[x]) now"],
		[
			"https://a.org/&amp;",
			"see [https://a.org/\\&amp;](https://a.org/\\&amp;) now",
		],
		["https://a.org/`x`", "see [https://a.org/\\`x\\`](https://a.org/`x`) now"],
	])(
		"link text %s that would read back differently keeps its escapes",
		(url, markdown) => expect(written(url)).toBe(markdown),
	);

	test("a URL with a pipe in a table cell keeps its escapes", () => {
		const url = "https://a.org/x|y";
		const cell = (header: boolean, content: unknown[]) => ({
			type: "tableRow",
			content: [{ type: "tableCell", attrs: { header }, content }],
		});
		const table = schema.nodeFromJSON({
			type: "table",
			attrs: { align: [null] },
			content: [
				{
					type: "tableHead",
					content: [cell(true, [{ type: "text", text: "a" }])],
				},
				{
					type: "tableBody",
					content: [
						cell(false, [
							{
								type: "text",
								text: url,
								marks: [{ type: "link", attrs: { url } }],
							},
						]),
					],
				},
			],
		});
		const markdown = serializeBlock(table);
		expect(markdown).toContain("[https://a.org/x\\|y](https://a.org/x\\|y)");
		expect(readBack(markdown)).toEqual([[url, url]]);
	});
});
