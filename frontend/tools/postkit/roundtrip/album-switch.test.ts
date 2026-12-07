import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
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
	const closing = sourceEnd - `</${name}>`.length;
	const inner = source.slice(sourceStart + 1 + name.length, closing);
	return `${source.slice(0, sourceStart)}<${tag}${inner}</${tag}>${source.slice(sourceEnd)}`;
};

const LAYOUT = /\s+layout="[^"]*"/;

const withoutLayout = (text: string, start: number, tag: Tag) => {
	const end = text.indexOf(`</${tag}>`, start);
	const album = text.slice(start, end).replace(LAYOUT, "");
	return `${text.slice(0, start)}${album}${text.slice(end)}`;
};

describe("switching every album of every post changes only its tags; a carousel drops layout", () => {
	for (const { slug, source } of posts()) {
		const baseline = createBaseline(source);
		const doc = docFromBaseline(baseline);
		const albums = albumsOf(doc);
		if (!albums.length) continue;
		test(`${slug}: ${albums.length} albums, there and back`, () => {
			albums.forEach(({ node }, index) => {
				const tag = node.attrs.name as Tag;
				const start = node.attrs.sourceStart as number;
				const there = switched(doc, index, OTHER[tag]);
				const file = serializeDoc(there, baseline);
				const swapped = retagged(source, node, OTHER[tag]);
				expect(file).toBe(
					tag === "Gallery"
						? withoutLayout(swapped, start, "Carousel")
						: swapped,
				);
				const kept = withoutLayout(source, start, tag);
				const quick = switched(there, index, tag);
				expect(serializeDoc(quick, baseline)).toBe(kept);
				const saved = createBaseline(file);
				const back = switched(docFromBaseline(saved), index, tag);
				expect(serializeDoc(back, saved)).toBe(kept);
			});
		}, 120_000);
	}
});
