import { describe, expect, test } from "bun:test";
import {
	Fragment,
	type MdxJsxAttribute,
	type Node as PmNode,
} from "blog.hloth.dev-editor/src/mdx-doc";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";
import { parseMdx } from "blog.hloth.dev-editor/src/mdx-doc/processor";
import { stripSpans } from "blog.hloth.dev-editor/src/mdx-doc/spans";
import type { JsxAttribute } from "blog.hloth.dev-editor/src/mdx-doc/attributes";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { childrenOf } from "blog.hloth.dev-editor/src/mdx-doc/to-mdast";
import { attributeText } from "blog.hloth.dev-editor/src/mdx-doc/serialize/attributes";
import { posts, readPost } from "../corpus";
import { docWith } from "./blocks";

const withAlt = (node: PmNode, name: string, value: string) =>
	node.type.create(
		{
			...node.attrs,
			attributes: (node.attrs.attributes as JsxAttribute[]).map((attribute) =>
				attribute.kind === "string" && attribute.name === name
					? { ...attribute, value }
					: attribute,
			),
		},
		node.content,
	);

const stringAttributes = (mdast: {
	attributes: (MdxJsxAttribute | { type: string })[];
}) =>
	mdast.attributes.filter(
		(attribute): attribute is MdxJsxAttribute =>
			attribute.type === "mdxJsxAttribute" &&
			typeof (attribute as MdxJsxAttribute).value === "string",
	);

describe("attribute edits splice in place across the corpus", () => {
	let attempted = 0;
	const failures: string[] = [];

	const check = (
		post: { slug: string; source: string },
		baseline: ReturnType<typeof createBaseline>,
		blocks: PmNode[],
		index: number,
		child: number | null,
		attribute: MdxJsxAttribute,
	) => {
		attempted += 1;
		const value = `${attribute.value} (edited)`;
		const next = [...blocks];
		if (child === null)
			next[index] = withAlt(blocks[index], attribute.name, value);
		else {
			const children = childrenOf(blocks[index]);
			children[child] = withAlt(children[child], attribute.name, value);
			next[index] = blocks[index].type.create(
				blocks[index].attrs,
				Fragment.fromArray(children),
			);
		}
		const output = serializeDoc(docWith(next), baseline);
		const start = attribute.position!.start.offset!;
		const end = attribute.position!.end.offset!;
		const expected =
			post.source.slice(0, start) +
			attributeText({ kind: "string", name: attribute.name, value }) +
			post.source.slice(end);
		if (output !== expected)
			failures.push(
				`${post.slug} block ${index}${child === null ? "" : ` child ${child}`} ${attribute.name}`,
			);
	};

	for (const post of posts()) {
		const baseline = createBaseline(post.source);
		const blocks = childrenOf(stripSpans(docFromBaseline(baseline)));
		baseline.blocks.forEach((block, index) => {
			if (
				block.mdast.type !== "mdxJsxFlowElement" ||
				!schema.nodes[blocks[index].type.name]?.spec.attrs?.attributes
			)
				return;
			for (const attribute of stringAttributes(block.mdast))
				check(post, baseline, blocks, index, null, attribute);
			block.mdast.children.forEach((childMdast, child) => {
				if (childMdast.type !== "mdxJsxFlowElement") return;
				for (const attribute of stringAttributes(childMdast))
					check(post, baseline, blocks, index, child, attribute);
			});
		});
	}

	test("every string attribute in the corpus, top-level or nested, splices byte-exactly", () => {
		expect(attempted).toBeGreaterThan(500);
		expect(failures).toEqual([]);
	});

	test("the spliced output still parses", () => {
		const post = readPost("blog/i-am-20");
		const baseline = createBaseline(post.source);
		const blocks = childrenOf(stripSpans(docFromBaseline(baseline)));
		const index = blocks.findIndex((node) => node.type.name === "image");
		const next = [...blocks];
		next[index] = withAlt(blocks[index], "alt", "parses fine");
		expect(() => parseMdx(serializeDoc(docWith(next), baseline))).not.toThrow();
	});
});

describe("nested component edits", () => {
	const post = readPost("blog/i-am-20");
	const baseline = createBaseline(post.source);
	const blocks = childrenOf(stripSpans(docFromBaseline(baseline)));
	const carouselIndex = blocks.findIndex(
		(node) => node.type.name === "carousel",
	);

	test("changing one image inside a carousel touches only that attribute", () => {
		const carousel = blocks[carouselIndex];
		const mdast = baseline.blocks[carouselIndex].mdast;
		if (mdast.type !== "mdxJsxFlowElement")
			throw new Error("expected a carousel");
		const firstChild = mdast.children[0];
		if (firstChild.type !== "mdxJsxFlowElement")
			throw new Error("expected an image child");
		const alt = firstChild.attributes.find(
			(attribute) =>
				attribute.type === "mdxJsxAttribute" && attribute.name === "alt",
		) as MdxJsxAttribute;
		const children = childrenOf(carousel);
		children[0] = withAlt(children[0], "alt", "Nested edit");
		const next = [...blocks];
		next[carouselIndex] = carousel.type.create(
			carousel.attrs,
			Fragment.fromArray(children),
		);
		const output = serializeDoc(docWith(next), baseline);
		expect(output).toBe(
			post.source.slice(0, alt.position!.start.offset) +
				'alt="Nested edit"' +
				post.source.slice(alt.position!.end.offset),
		);
	});

	test("a self-closing image gains a caption without losing its tag formatting", () => {
		const index = blocks.findIndex(
			(node, i) =>
				node.type.name === "image" &&
				baseline.blocks[i].mdast.type === "mdxJsxFlowElement" &&
				(baseline.blocks[i].mdast as { children: unknown[] }).children
					.length === 0,
		);
		const original = blocks[index];
		const withCaption = original.type.create(
			original.attrs,
			schema.nodes.paragraph.create(null, schema.text("New caption")),
		);
		const next = [...blocks];
		next[index] = withCaption;
		const output = serializeDoc(docWith(next), baseline);
		const { start } = baseline.blocks[index];
		expect(output.slice(start)).toMatch(
			/^<Image\n\t[\s\S]*?"\n>\n\tNew caption\n<\/Image>/,
		);
		expect(() => parseMdx(output)).not.toThrow();
	});
});
