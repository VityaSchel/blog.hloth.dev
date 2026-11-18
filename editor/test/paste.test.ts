import { describe, expect, test } from "bun:test";
import "./dom";
import { DOMParser } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { markdownOf } from "./doc-fixture";

const paste = (html: string): string => {
	const container = document.createElement("div");
	container.innerHTML = html;
	const doc = DOMParser.fromSchema(schema).parse(container);
	return markdownOf(doc);
};

describe("pasted HTML is reduced to the blog's own vocabulary", () => {
	test("styling, fonts and colours are dropped", () => {
		const result = paste(
			'<p style="background:#f00;font-family:Comic Sans"><span style="color:lime">Coloured</span> text</p>',
		);
		expect(result).toBe("Coloured text");
		expect(result).not.toContain("style");
		expect(result).not.toContain("color");
	});

	test("semantic emphasis survives and normalises", () => {
		expect(paste("<p><b>bold</b> and <i>italic</i></p>")).toBe(
			"**bold** and _italic_",
		);
	});

	test("inline styles that imply emphasis are kept as emphasis", () => {
		expect(paste('<p><span style="font-weight:700">heavy</span></p>')).toBe(
			"**heavy**",
		);
	});

	test("headings, lists and quotes keep their structure", () => {
		expect(paste("<h2>Title</h2><ul><li>one</li><li>two</li></ul>")).toBe(
			"## Title\n\n- one\n- two",
		);
		expect(paste("<blockquote><p>quoted</p></blockquote>")).toBe("> quoted");
	});

	test("links keep href and drop tracking attributes", () => {
		expect(
			paste(
				'<p><a href="https://example.org" onclick="steal()" class="x">go</a></p>',
			),
		).toBe("[go](https://example.org)");
	});

	test("marks map to the blog's highlight element", () => {
		expect(paste("<p><mark>lit</mark></p>")).toBe("<mark>lit</mark>");
	});

	test("scripts, iframes and unknown elements are stripped", () => {
		const result = paste(
			'<p>before</p><script>alert(1)<\/script><iframe src="https://evil"></iframe><custom-widget>x</custom-widget><p>after</p>',
		);
		expect(result).not.toContain("script");
		expect(result).not.toContain("iframe");
		expect(result).not.toContain("custom-widget");
		expect(result).toContain("before");
		expect(result).toContain("after");
	});

	test("images pasted as HTML do not smuggle remote sources", () => {
		expect(
			paste('<p><img src="https://tracker.example/pixel.gif"></p>'),
		).not.toContain("tracker.example");
	});
});
