import { describe, expect, test } from "bun:test";
import { Transform } from "prosemirror-transform";
import { loaded } from "./doc-fixture";
import { attributeValue, withAttribute } from "../src/mdx-doc/attributes";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { urlBlock } from "../src/chrome/paste-url";

const readUrl = (source: string) =>
	attributeValue(loaded(source).doc.lastChild!.attrs.attributes, "url");

const appended = (url: string) => {
	const { baseline, doc } = loaded("Intro.\n");
	const next = new Transform(doc).insert(
		doc.content.size,
		urlBlock("card", url),
	);
	return serializeDoc(next.doc, baseline);
};

const edited = (url: string) => {
	const { baseline, doc } = loaded('<RichLink url="https://example.org" />\n');
	const node = doc.firstChild!;
	const attributes = withAttribute(node.attrs.attributes, "url", {
		kind: "string",
		value: url,
	});
	const next = new Transform(doc).setNodeMarkup(0, null, {
		...node.attrs,
		attributes,
	});
	return serializeDoc(next.doc, baseline);
};

describe("an attribute value that looks like a character reference", () => {
	test.each([
		["a new block", appended],
		["an edited attribute", edited],
	])("in %s is written so it reads back as typed", (_where, write) => {
		const url = "https://example.org/?a=1&amp;b=2&#38;c";
		const source = write(url);
		expect(source).toContain(
			'url="https://example.org/?a=1&amp;amp;b=2&amp;#38;c"',
		);
		expect(readUrl(source)).toBe(url);
	});

	test.each([
		["a new block", appended],
		["an edited attribute", edited],
	])("in %s a bare & stays as the author writes it", (_where, write) => {
		const url = "https://www.youtube.com/watch?v=vD4HWD_IQrA&t=10s";
		const source = write(url);
		expect(source).toContain(`url="${url}"`);
		expect(readUrl(source)).toBe(url);
	});
});
