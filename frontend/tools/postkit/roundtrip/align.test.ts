import { describe, expect, test } from "bun:test";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";
import { childrenOf } from "blog.hloth.dev-editor/src/mdx-doc/to-mdast";
import { stripSpans } from "blog.hloth.dev-editor/src/mdx-doc/spans";
import { nodeHash } from "blog.hloth.dev-editor/src/mdx-doc/hash";
import {
	alignBlocks,
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { readPost } from "../corpus";
import { docWith } from "./blocks";

const post = readPost("blog/taken-on-grindr-hack");
const baseline = createBaseline(post.source);
const blocks = baseline.blocks.map((block) => block.node);
const paragraph = (text: string) =>
	schema.nodes.paragraph.create(null, schema.text(text));

describe("hash alignment ignores spans", () => {
	test("a spanless copy hashes identically to the original", () => {
		for (const block of blocks)
			expect(nodeHash(stripSpans(block))).toBe(nodeHash(block));
	});

	test("a spanless document serializes byte-identically", () => {
		expect(serializeDoc(stripSpans(docFromBaseline(baseline)), baseline)).toBe(
			post.source,
		);
	});

	test("every unedited block pairs as same", () => {
		const pairs = alignBlocks(
			childrenOf(stripSpans(docFromBaseline(baseline))),
			blocks,
		);
		expect(
			pairs.every(
				(pair, index) => pair?.kind === "same" && pair.index === index,
			),
		).toBe(true);
	});
});

describe("edits stay byte-minimal without client spans", () => {
	const spanless = childrenOf(stripSpans(docFromBaseline(baseline)));
	const firstParagraph = spanless.findIndex(
		(node) => node.type.name === "paragraph",
	);

	test("a moved block keeps its original bytes", () => {
		const next = [...spanless];
		const [moved] = next.splice(firstParagraph, 1);
		next.splice(firstParagraph + 2, 0, moved);
		const output = serializeDoc(docWith(next), baseline);
		const span = blocks[firstParagraph].attrs;
		expect(output).toContain(
			post.source.slice(span.sourceStart, span.sourceEnd),
		);
		expect(output.length).toBeGreaterThan(post.source.length - 10);
	});

	test("an empty paragraph is dropped rather than written", () => {
		const next = [...spanless];
		next.splice(firstParagraph + 1, 0, schema.nodes.paragraph.create());
		expect(serializeDoc(docWith(next), baseline)).toBe(post.source);
	});

	test("the second save after a re-baseline is still minimal", () => {
		const next = [...spanless];
		next[firstParagraph] = paragraph("First edit.");
		const written = serializeDoc(docWith(next), baseline);
		const rebaselined = createBaseline(written);
		const again = childrenOf(stripSpans(docFromBaseline(rebaselined)));
		again[firstParagraph + 1] = paragraph("Second edit.");
		const output = serializeDoc(docWith(again), rebaselined);
		const changed = output
			.split("\n")
			.filter((line) => !written.split("\n").includes(line));
		expect(changed).toEqual(["Second edit."]);
	});
});
