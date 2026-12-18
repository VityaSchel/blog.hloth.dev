import { describe, expect, test } from "bun:test";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";
import type { JsxAttribute } from "blog.hloth.dev-editor/src/mdx-doc/attributes";
import {
	createBaseline,
	serializeBlock,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { readPost } from "../corpus";
import { docWith } from "./blocks";

const post = readPost("blog/taken-on-grindr-hack");
const baseline = createBaseline(post.source);
const blocks = baseline.blocks.map((block) => block.node);

const indexOfType = (name: string) =>
	blocks.findIndex((block) => block.type.name === name);

describe("splice serialization", () => {
	test("editing one paragraph rewrites only that paragraph", () => {
		const index = indexOfType("paragraph");
		const original = blocks[index];
		const edited = schema.nodes.paragraph.create(original.attrs, [
			schema.text("Replaced body text."),
		]);
		const next = [...blocks];
		next[index] = edited;
		expect(serializeDoc(docWith(next), baseline)).toBe(
			post.source.slice(0, original.attrs.sourceStart) +
				serializeBlock(edited) +
				post.source.slice(original.attrs.sourceEnd),
		);
	});

	test("changing a heading level rewrites only that heading", () => {
		const index = indexOfType("heading");
		const original = blocks[index];
		const edited = schema.nodes.heading.create(
			{ ...original.attrs, depth: 3 },
			original.content,
		);
		const next = [...blocks];
		next[index] = edited;
		expect(serializeDoc(docWith(next), baseline)).toBe(
			post.source.slice(0, original.attrs.sourceStart) +
				serializeBlock(edited) +
				post.source.slice(original.attrs.sourceEnd),
		);
	});

	test("editing a component attribute rewrites only that attribute", () => {
		const index = indexOfType("image");
		const original = blocks[index];
		const mdast = baseline.blocks[index].mdast;
		if (mdast.type !== "mdxJsxFlowElement")
			throw new Error("expected a component");
		const alt = mdast.attributes.find(
			(attribute) =>
				attribute.type === "mdxJsxAttribute" && attribute.name === "alt",
		)!;
		const attributes = (original.attrs.attributes as JsxAttribute[]).map(
			(attribute) =>
				attribute.kind === "string" && attribute.name === "alt"
					? { ...attribute, value: "A rewritten alt" }
					: attribute,
		);
		const edited = schema.nodes.image.create(
			{ ...original.attrs, attributes },
			original.content,
		);
		const next = [...blocks];
		next[index] = edited;
		expect(serializeDoc(docWith(next), baseline)).toBe(
			post.source.slice(0, alt.position!.start.offset) +
				'alt="A rewritten alt"' +
				post.source.slice(alt.position!.end.offset),
		);
	});

	test("inserting a block leaves every neighbour untouched", () => {
		const index = indexOfType("paragraph");
		const inserted = schema.nodes.paragraph.create(null, [
			schema.text("A brand new paragraph."),
		]);
		const next = [...blocks];
		next.splice(index + 1, 0, inserted);
		expect(serializeDoc(docWith(next), baseline)).toBe(
			post.source.slice(0, blocks[index].attrs.sourceEnd) +
				"\n\n" +
				serializeBlock(inserted) +
				post.source.slice(blocks[index].attrs.sourceEnd),
		);
	});

	test("deleting a block removes exactly its bytes", () => {
		const index = blocks.findIndex(
			(block, position) => position > 0 && block.type.name === "paragraph",
		);
		const next = blocks.filter((_, position) => position !== index);
		const previous = baseline.blocks[index - 1];
		const following = baseline.blocks[index + 1];
		expect(serializeDoc(docWith(next), baseline)).toBe(
			post.source.slice(0, previous.end) +
				following.preamble +
				post.source.slice(following.start),
		);
	});
});
