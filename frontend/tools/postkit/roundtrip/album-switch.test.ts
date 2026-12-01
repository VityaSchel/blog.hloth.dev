import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "blog.hloth.dev-editor/src/mdx-doc/attributes";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { convertImageForm } from "blog.hloth.dev-editor/src/chrome/image-conversions";
import { posts } from "../corpus";

const OTHER = { Carousel: "Gallery", Gallery: "Carousel" } as const;

type Tag = keyof typeof OTHER;

const albumsOf = (doc: PmNode) => {
	const found: { pos: number; node: PmNode }[] = [];
	doc.descendants((node, pos) => {
		const album = node.type.name === "carousel" || node.type.name === "gallery";
		if (album) found.push({ pos, node });
		return !album;
	});
	return found;
};

const switched = (doc: PmNode, index: number, tag: Tag) => {
	let state = EditorState.create({ doc });
	const form = tag === "Carousel" ? "carousel" : "gallery";
	const { pos } = albumsOf(doc)[index]!;
	convertImageForm(pos, form)(state, (tr) => (state = state.apply(tr)));
	return state.doc;
};

const retagged = (source: string, album: PmNode, tag: Tag) => {
	const { sourceStart, sourceEnd, name } = album.attrs;
	const first = album.firstChild!.attrs.sourceStart as number;
	const opening = source.slice(sourceStart, first);
	const gap = /\s*$/.exec(opening)![0];
	const inner = source.slice(first, sourceEnd - `</${name}>`.length);
	return `${source.slice(0, sourceStart)}<${tag}>${gap}${inner}</${tag}>${source.slice(sourceEnd)}`;
};

describe("switching every album of every post changes only its tags", () => {
	for (const { slug, source } of posts()) {
		const baseline = createBaseline(source);
		const doc = docFromBaseline(baseline);
		const albums = albumsOf(doc);
		if (!albums.length) continue;
		test(`${slug}: ${albums.length} albums, there and back`, () => {
			albums.forEach(({ node }, index) => {
				const tag = node.attrs.name as Tag;
				const restored = jsxAttributes(node).length
					? retagged(source, node, tag)
					: source;
				const there = switched(doc, index, OTHER[tag]);
				const file = serializeDoc(there, baseline);
				expect(file).toBe(retagged(source, node, OTHER[tag]));
				const quick = switched(there, index, tag);
				expect(serializeDoc(quick, baseline)).toBe(restored);
				const saved = createBaseline(file);
				const back = switched(docFromBaseline(saved), index, tag);
				expect(serializeDoc(back, saved)).toBe(restored);
			});
		}, 120_000);
	}
});
