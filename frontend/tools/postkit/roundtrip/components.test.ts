import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";
import {
	createBaseline,
	docFromBaseline,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { serializeBlock } from "blog.hloth.dev-editor/src/mdx-doc/serialize/block";
import { tabIndentJsx } from "blog.hloth.dev-editor/src/mdx-doc/serialize/indent";
import { posts } from "../corpus";

const paragraph = () =>
	schema.nodes.paragraph.create(null, schema.text("caption"));
const image = () => schema.nodes.image.create({ attributes: [] });

describe("component content rules", () => {
	test("an image takes at most one caption paragraph", () => {
		expect(() => schema.nodes.image.createChecked({}, [])).not.toThrow();
		expect(() =>
			schema.nodes.image.createChecked({}, [paragraph()]),
		).not.toThrow();
		expect(() =>
			schema.nodes.image.createChecked({}, [paragraph(), paragraph()]),
		).toThrow();
	});

	test("a carousel only holds images and videos", () => {
		expect(() =>
			schema.nodes.carousel.createChecked({}, [image(), image()]),
		).not.toThrow();
		expect(() =>
			schema.nodes.carousel.createChecked({}, [paragraph()]),
		).toThrow();
		expect(() => schema.nodes.carousel.createChecked({}, [])).toThrow();
	});

	test("a gallery only holds images and videos and keeps its caption prop", () => {
		expect(() =>
			schema.nodes.gallery.createChecked({ name: "Gallery" }, [
				image(),
				image(),
			]),
		).not.toThrow();
		expect(() =>
			schema.nodes.gallery.createChecked({}, [paragraph()]),
		).toThrow();
		expect(() => schema.nodes.gallery.createChecked({}, [])).toThrow();
	});

	test("a sketch is an atom block", () => {
		expect(schema.nodes.sketch.isAtom).toBe(true);
		expect(schema.nodes.sketch.isBlock).toBe(true);
	});

	test("a callout may be empty or hold prose", () => {
		expect(() => schema.nodes.callout.createChecked({}, [])).not.toThrow();
		expect(() =>
			schema.nodes.callout.createChecked({}, [paragraph()]),
		).not.toThrow();
	});

	test("rich links and emoji are atoms, emoji and generic inline nodes are never selectable or draggable", () => {
		expect(schema.nodes.richLink.isAtom).toBe(true);
		expect(schema.nodes.emoji.isAtom).toBe(true);
		expect(schema.nodes.emoji.spec.selectable).toBe(false);
		expect(schema.nodes.emoji.spec.draggable).toBe(false);
		expect(schema.nodes.jsxInline.spec.selectable).toBe(false);
		expect(schema.nodes.jsxInline.spec.draggable).toBe(false);
	});
});

const MDX_COMMENT = /^\{\s*\/\*[\s\S]*\*\/\s*\}$/;

const isComment = (node: PmNode) =>
	node.attrs.mdastType === "mdxFlowExpression" &&
	MDX_COMMENT.test(String(node.attrs.value));

describe("corpus conversion", () => {
	const counts = new Map<string, number>();
	const fallbacks: string[] = [];
	const opaque: string[] = [];
	for (const post of posts())
		docFromBaseline(createBaseline(post.source)).descendants((node) => {
			counts.set(node.type.name, (counts.get(node.type.name) ?? 0) + 1);
			if (
				node.type.name === "jsxBlock" &&
				/^[A-Z]/.test(String(node.attrs.name))
			)
				fallbacks.push(`${post.slug}: ${node.attrs.name}`);
			if (node.type.name === "unknownBlock" && !isComment(node))
				opaque.push(`${post.slug}: ${node.attrs.mdastType}`);
		});

	test("every known component converts to its own node type", () => {
		expect(fallbacks).toEqual([]);
		for (const name of [
			"image",
			"video",
			"embed",
			"callout",
			"carousel",
			"gallery",
			"sketch",
			"panorama",
			"attachments",
			"richLink",
			"emoji",
		])
			expect(counts.get(name) ?? 0).toBeGreaterThan(0);
	});

	test("only lowercase HTML elements use the generic block", () => {
		expect(counts.get("jsxBlock") ?? 0).toBeLessThanOrEqual(2);
		expect(opaque).toEqual([]);
	});
});

describe("new component blocks are indented with tabs", () => {
	test("children and nested tags get one tab per level, code keeps its own spaces", () => {
		const text = [
			"<Callout>",
			"  Inside",
			"  <Image",
			"    src={x}",
			'    alt="a"',
			"  />",
			"  ```js",
			"    indented();",
			"  ```",
			"</Callout>",
		].join("\n");
		expect(tabIndentJsx(text)).toBe(
			[
				"<Callout>",
				"\tInside",
				"\t<Image",
				"\t\tsrc={x}",
				'\t\talt="a"',
				"\t/>",
				"\t```js",
				"\t  indented();",
				"\t```",
				"</Callout>",
			].join("\n"),
		);
	});

	test("a serialized callout uses tabs", () => {
		const callout = schema.nodes.callout.createChecked(
			{ name: "Callout", attributes: [] },
			schema.nodes.paragraph.create(null, schema.text("Inside")),
		);
		expect(serializeBlock(callout)).toBe("<Callout>\n\tInside\n</Callout>");
	});
});
