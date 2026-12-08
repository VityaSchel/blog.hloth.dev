import { describe, expect, test } from "bun:test";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import type { Element, ElementContent } from "hast";
import { dropEmptyHead, hasEmptyHead } from "./headless-table";
import { rehypeHeadlessTables } from "../plugins/rehype-headless-tables";
import { rehypeTableScroll } from "../plugins/rehype-table-scroll";

const render = async (markdown: string, headless = true) => {
	const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);
	if (headless) processor.use(rehypeHeadlessTables);
	return String(
		await processor
			.use(rehypeTableScroll)
			.use(rehypeStringify)
			.process(markdown),
	);
};

const h = (
	tagName: string,
	children: (ElementContent | string)[],
): Element => ({
	type: "element",
	tagName,
	properties: {},
	children: children.map((child) =>
		typeof child === "string" ? { type: "text", value: child } : child,
	),
});

const HEADLESS = "|   |   |\n| :-: | --: |\n| a | b |\n| c | d |\n";
const NORMAL = "| A | B |\n| :-: | --: |\n| a | b |\n";

describe("rehypeHeadlessTables", () => {
	test("drops the head of a table whose header cells are all empty", async () => {
		expect(await render(HEADLESS)).toBe(
			[
				'<div class="table-scroll"><table>',
				"<tbody>",
				"<tr>",
				'<td align="center">a</td>',
				'<td align="right">b</td>',
				"</tr>",
				"<tr>",
				'<td align="center">c</td>',
				'<td align="right">d</td>',
				"</tr>",
				"</tbody>",
				"</table></div>",
			].join("\n"),
		);
	});

	test("renders a table with any header text exactly as before", async () => {
		const sources = [
			NORMAL,
			"|   | B |\n| - | - |\n| a | b |\n",
			"| A |   |\n| - | - |\n| a | b |\n",
			"| `x` |   |\n| - | - |\n| a | b |\n",
			"| ![i](i.png) |   |\n| - | - |\n| a | b |\n",
			"| &nbsp; |   |\n| - | - |\n| a | b |\n",
		];
		for (const source of sources)
			expect(await render(source)).toBe(await render(source, false));
		expect(await render(NORMAL)).toContain("<thead>");
	});

	test("keeps the head of a header-only table, the only row it has", async () => {
		const source = "|   |   |\n| - | - |\n";
		expect(await render(source)).toBe(await render(source, false));
		expect(await render(source)).toContain("<thead>");
	});

	test("changes only the headless table among several", async () => {
		const html = await render(`${NORMAL}\n${HEADLESS}\n${NORMAL}`);
		expect(html.match(/<thead>/g)).toHaveLength(2);
		expect(html.match(/<tbody>/g)).toHaveLength(3);
		expect(html.match(/<table>/g)).toHaveLength(3);
	});

	test("leaves the rest of the document alone", async () => {
		const source = `# Title\n\nText with a | pipe.\n\n${HEADLESS}\nAfter.\n`;
		const html = await render(source);
		expect(html.startsWith("<h1>Title</h1>\n<p>Text with a | pipe.</p>")).toBe(
			true,
		);
		expect(html.endsWith("</table></div>\n<p>After.</p>")).toBe(true);
	});
});

describe("hasEmptyHead", () => {
	const row = (tag: "th" | "td", ...texts: string[]) =>
		h(
			"tr",
			texts.map((text) => h(tag, text ? [text] : [])),
		);

	test("needs a head with only empty cells and at least one body row", () => {
		const empty = h("thead", [row("th", "", "")]);
		const body = h("tbody", [row("td", "a", "b")]);
		expect(hasEmptyHead(h("table", [empty, body]))).toBe(true);
		expect(hasEmptyHead(h("table", [empty]))).toBe(false);
		expect(hasEmptyHead(h("table", [empty, h("tbody", [])]))).toBe(false);
		expect(hasEmptyHead(h("table", [body]))).toBe(false);
		const named = h("thead", [row("th", "", "B")]);
		expect(hasEmptyHead(h("table", [named, body]))).toBe(false);
		const spaced = h("thead", [h("tr", [h("th", [" "])])]);
		expect(hasEmptyHead(h("table", [spaced, body]))).toBe(false);
	});

	test("dropEmptyHead removes only the head and reports it", () => {
		const body = h("tbody", [row("td", "a")]);
		const table = h("table", [h("thead", [row("th", "")]), body]);
		expect(dropEmptyHead(table)).toBe(true);
		expect(table.children).toEqual([body]);
		expect(dropEmptyHead(table)).toBe(false);
		expect(table.children).toEqual([body]);
	});
});
