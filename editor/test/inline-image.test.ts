import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import type { Node as PmNode } from "prosemirror-model";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { nodeHash } from "../src/mdx-doc/hash";
import { specForNode, hasSettings } from "../src/mdx-doc/schema";
import { rendersAsFragment } from "../src/nodeviews/paragraph";
import { loaded, markdownOf } from "./doc-fixture";

const images = (doc: PmNode) => {
	const found: PmNode[] = [];
	doc.descendants((node) => {
		if (node.type.name === "inlineImage") found.push(node);
	});
	return found;
};

const FORMS = [
	["a bare image in text", "its okey ![](./a.avif), quiet.\n"],
	["alt and title", 'A ![smile *face*](./a.avif "Title") here.\n'],
	["an angle-bracket URL", "A ![x](<./a b.avif>) here.\n"],
	["escaped alt", "A ![a \\*b\\* \\[c\\]](./a.avif) here.\n"],
	["inside a link", "See [![](./a.avif) the site](https://x.org).\n"],
	[
		"inside emphasis",
		"_soft ![](./a.avif) words_ and **bold ![](./b.avif)**\n",
	],
	["alone in its paragraph", "Before.\n\n![](./a.avif)\n\nAfter.\n"],
	["in a heading", "## Title ![](./a.avif)\n"],
	["in a list item", "- one ![](./a.avif)\n- two\n"],
	["in a quote", "> quoted ![](./a.avif) text\n"],
	[
		"in a callout",
		'<Callout icon="smarty">\n\tHi ![](./a.avif) there.\n</Callout>\n',
	],
	["two in a row", "![](./a.avif)![](./b.avif) twins\n"],
	["character references", "Some&#x20;text ![](./a.avif)&#x20;end\n"],
] as const;

describe("Markdown images inside text", () => {
	test("parse into inline image nodes with url, alt and title", () => {
		const { doc } = loaded('A ![smile *face*](./a.avif "Title") here.\n');
		const [image] = images(doc);
		expect(image.attrs).toMatchObject({
			url: "./a.avif",
			alt: "smile face",
			title: "Title",
		});
		expect(image.isInline && image.isAtom).toBe(true);
		expect(doc.firstChild!.type.name).toBe("paragraph");
	});

	test.each(FORMS)("%s round-trips byte for byte", (_, source) => {
		const { baseline, doc } = loaded(source);
		expect(images(doc).length).toBeGreaterThan(0);
		expect(serializeDoc(doc, baseline)).toBe(source);
	});

	test.each(FORMS)("%s reparses to the same document", (_, source) => {
		const { doc } = loaded(source);
		expect(nodeHash(loaded(`${markdownOf(doc)}\n`).doc)).toBe(nodeHash(doc));
	});

	test("a paragraph holding only an image stays a paragraph", () => {
		const { doc } = loaded("![](./a.avif)\n");
		expect(rendersAsFragment(doc.firstChild!)).toBe(false);
	});

	test("an image is never an unknown placeholder any more", () => {
		const { doc } = loaded("its okey ![](./a.avif), quiet.\n");
		let unknown = 0;
		doc.descendants((node) => {
			if (node.type.name === "unknownInline") unknown += 1;
		});
		expect(unknown).toBe(0);
	});

	test("its settings are Source and Alt text", () => {
		const spec = specForNode("inlineImage");
		expect(spec?.label).toBe("Inline image");
		expect(spec?.props.map((prop) => prop.name)).toEqual(["src", "alt"]);
		expect(hasSettings(spec)).toBe(true);
	});
});

const DRAFT = new URL(
	"../../frontend/src/content/drafts/spain-geek-trip/index.mdx",
	import.meta.url,
);
const draft = existsSync(DRAFT) ? readFileSync(DRAFT, "utf8") : "";
const LINE = "its okey ![](./d659ef34f7992315.avif), quiet";
const hasLine = draft.includes(LINE);

describe("the spain-geek-trip draft, read only", () => {
	test.skipIf(!hasLine)("round-trips byte for byte", () => {
		const { baseline, doc } = loaded(draft);
		expect(serializeDoc(doc, baseline)).toBe(draft);
	});

	test.skipIf(!hasLine)("holds the glyph as an inline image", () => {
		const { doc } = loaded(draft);
		const glyph = images(doc).find(
			(node) => node.attrs.url === "./d659ef34f7992315.avif",
		);
		expect(glyph?.attrs.alt).toBe("");
		expect(glyph?.attrs.title).toBeNull();
	});
});
