import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { visit } from "unist-util-visit";
import {
	attributeValue,
	jsxAttributes,
	withAttribute,
} from "../src/mdx-doc/attributes";
import { parseMdx } from "../src/mdx-doc/processor";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { hasLineBreak, textInput, textOf } from "../src/mdx-doc/text-attribute";
import { isOn, namedAttribute } from "../src/ui/inspector/inspector-values";
import { componentSpecs } from "blog.hloth.dev-shared/src/component-specs";
import { literalValue } from "../src/host/literal";
import { loaded } from "./doc-fixture";

const FILE = new URL(
	"../../frontend/src/content/blog/i-am-20/index.mdx",
	import.meta.url,
);
const present = existsSync(FILE);
const source = present ? readFileSync(FILE, "utf8") : "";
const IMAGE = componentSpecs.find((spec) => spec.name === "Image")!.props;

type Element = MdxJsxFlowElement | MdxJsxTextElement;
type Span = { start: number; end: number };

const altSpans = () => {
	const spans = new Map<string, Span>();
	visit(parseMdx(source), (node) => {
		const element = node as Element;
		if (element.name !== "Image") return;
		const find = (name: string) =>
			element.attributes.find(
				(entry) => entry.type === "mdxJsxAttribute" && entry.name === name,
			);
		const src = find("src")?.value;
		const alt = find("alt")?.position;
		if (src && typeof src !== "string" && alt)
			spans.set(src.value, {
				start: alt.start.offset!,
				end: alt.end.offset!,
			});
	});
	return spans;
};

type Found = { pos: number; node: PmNode; src: string; text: string | null };

const images = (doc: PmNode) => {
	const found: (Found & { caption: boolean })[] = [];
	doc.descendants((node, pos) => {
		if (node.attrs.name !== "Image") return true;
		const attributes = jsxAttributes(node);
		found.push({
			pos,
			node,
			src: attributeValue(attributes, "src") ?? "",
			text: textOf(namedAttribute(attributes, "alt")),
			caption: isOn(attributes, IMAGE, "forceAlt"),
		});
		return false;
	});
	return found;
};

const edit = (doc: PmNode, image: Found, text: string) => {
	const attributes = jsxAttributes(image.node);
	const current = namedAttribute(attributes, "alt");
	const input = textInput(text, { current, origin: current, required: true });
	return new Transform(doc).setNodeMarkup(image.pos, null, {
		...image.node.attrs,
		attributes: withAttribute(attributes, "alt", input),
	}).doc;
};

const changed = (before: string, after: string): Span => {
	let start = 0;
	while (start < before.length && before[start] === after[start]) start += 1;
	let tail = 0;
	while (
		tail < before.length - start &&
		before[before.length - 1 - tail] === after[after.length - 1 - tail]
	)
		tail += 1;
	return { start, end: before.length - tail };
};

const { baseline, doc } = present
	? loaded(source)
	: { baseline: null, doc: null };
const all = doc ? images(doc) : [];
const multi = all.filter(
	(image) => image.caption && hasLineBreak(image.text ?? ""),
);
const spans = present ? altSpans() : new Map<string, Span>();
const bytesOf = (image: Found) => {
	const span = spans.get(image.src)!;
	return source.slice(span.start, span.end);
};

describe.skipIf(!present)("the real i-am-20 post, read only", () => {
	test(`its ${multi.length} multi-line caption alts read as the published text`, () => {
		expect(multi.length).toBeGreaterThan(0);
		for (const image of multi) {
			const value = attributeValue(jsxAttributes(image.node), "alt")!;
			expect(image.text).toBe(literalValue(value) as string);
		}
	});

	test(`editing another image leaves all ${multi.length} multi-line alts byte-identical`, () => {
		const other = all.find((image) => !image.caption && image.text !== null)!;
		const written = serializeDoc(
			edit(doc!, other, "A new alt\nwith two lines"),
			baseline!,
		);
		for (const image of multi) expect(written).toContain(bytesOf(image));
		const region = changed(source, written);
		const span = spans.get(other.src)!;
		expect(region.start).toBeGreaterThanOrEqual(span.start);
		expect(region.end).toBeLessThanOrEqual(span.end);
		expect(written.slice(span.start, region.start)).toBe("alt=");
	});

	test("editing one multi-line alt changes only its string, and the same text writes the same bytes", () => {
		const [first, ...rest] = multi;
		const text = `${first.text}\nOne more line.`;
		const written = serializeDoc(edit(doc!, first, text), baseline!);
		for (const image of rest) expect(written).toContain(bytesOf(image));
		const region = changed(source, written);
		const span = spans.get(first.src)!;
		expect(region.start).toBeGreaterThan(span.start);
		expect(region.end).toBeLessThan(span.end);
		expect(serializeDoc(edit(doc!, first, first.text!), baseline!)).toBe(
			source,
		);
	});
});
