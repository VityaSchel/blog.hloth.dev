import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { schema } from "blog.hloth.dev-editor/src/mdx-doc/schema";
import { posts } from "../corpus";

const KNOWN = [
	["blog/i-am-20", "Seek to 2:58:00 to find me!"],
	["blog/i-have-mold-food-and-i-must-eat", "miau :D i love my life!!"],
	["blog/i-have-mold-food-and-i-must-eat", "pspspsps aww kitty plays"],
];

const captionedEmbeds = (doc: PmNode) => {
	const found: { pos: number; node: PmNode }[] = [];
	doc.descendants((node, pos) => {
		if (node.attrs.name === "Embed" && node.childCount)
			found.push({ pos, node });
		return node.attrs.name !== "Embed";
	});
	return found;
};

const sourceOf = (source: string, node: PmNode) =>
	source.slice(node.attrs.sourceStart, node.attrs.sourceEnd);

const corpus = posts().flatMap(({ slug, source }) => {
	const baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	return captionedEmbeds(doc).map((embed, index) => ({
		slug,
		source,
		baseline,
		doc,
		index,
		...embed,
	}));
});

const edit = (
	doc: PmNode,
	at: number,
	change: (state: EditorState, start: number, end: number) => EditorState,
) => {
	const state = EditorState.create({ doc });
	const caption = doc.nodeAt(at)!.firstChild!;
	const start = at + 2;
	return change(state, start, start + caption.content.size).doc;
};

describe("the real posts' embed captions", () => {
	test("the three captioned embeds of the posts are read as captions", () => {
		for (const [slug, text] of KNOWN)
			expect(
				corpus.some(
					(embed) =>
						embed.slug === slug &&
						embed.node.firstChild!.textContent.startsWith(text),
				),
				`${slug}: ${text}`,
			).toBe(true);
	});

	for (const { slug, index, source, baseline, doc, pos, node } of corpus) {
		const label = `${slug} embed ${index + 1}`;
		const original = sourceOf(source, node);

		test(`${label}: unedited, the file is byte-identical`, () => {
			expect(original).toMatch(/^<Embed [^>]*>\n\t[^\n]/);
			expect(original.endsWith("\n</Embed>")).toBe(true);
			expect(serializeDoc(doc, baseline)).toBe(source);
		});

		test(`${label}: typing at the caption's end changes only that line`, () => {
			const typed = edit(doc, pos, (state, _start, end) =>
				state.apply(state.tr.insert(end, schema.text(" (edited)"))),
			);
			const closing = node.attrs.sourceEnd - "\n</Embed>".length;
			expect(serializeDoc(typed, baseline)).toBe(
				`${source.slice(0, closing)} (edited)${source.slice(closing)}`,
			);
		});

		test(`${label}: removing the caption leaves a bare embed`, () => {
			const removed = edit(doc, pos, (state, start, end) =>
				state.apply(state.tr.delete(start - 1, end + 1)),
			);
			const opening = original.slice(0, original.indexOf(">"));
			expect(serializeDoc(removed, baseline)).toBe(
				`${source.slice(0, node.attrs.sourceStart)}${opening} />${source.slice(node.attrs.sourceEnd)}`,
			);
		});
	}
});
