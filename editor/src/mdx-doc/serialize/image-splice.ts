import type { Image, PhrasingContent } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { sourceOf } from "../glyphs";
import { schema } from "../schema";
import { serializeBlock } from "./block";
import { span } from "./edits";
import type { Markers } from "./markers";
import { offsetsAt, type SourceMap } from "./source-map";

type Range = { from: number; to: number };
type Written = { at: number; start: number; end: number; image: Image };
type Placed = { at: number; node: PmNode };

export type ImageSplice = {
	leaf: PmNode;
	children: PhrasingContent[];
	source: string;
	range: Range;
	map: SourceMap;
	markers?: Markers;
};

const writtenImages = (children: PhrasingContent[]) => {
	const found: Written[] = [];
	let at = 0;
	const walk = (nodes: PhrasingContent[]) => {
		for (const node of nodes)
			if (node.type === "text" || node.type === "inlineCode")
				at += node.value.length;
			else if (node.type === "image")
				found.push({ at, ...span(node), image: node });
			else if ("children" in node) walk(node.children);
	};
	walk(children);
	return found;
};

const placedImages = (leaf: PmNode) => {
	const found: Placed[] = [];
	let at = 0;
	leaf.descendants((child) => {
		if (child.isText) at += sourceOf(child).length;
		else if (child.type === schema.nodes.inlineImage)
			found.push({ at, node: child });
	});
	return found;
};

const same = (written: Written, placed: Placed) =>
	written.at === placed.at &&
	written.image.url === placed.node.attrs.url &&
	(written.image.alt ?? "") === placed.node.attrs.alt &&
	(written.image.title ?? null) === placed.node.attrs.title;

const changed = (written: Written[], placed: Placed[]) => {
	let head = 0;
	while (
		head < written.length &&
		head < placed.length &&
		same(written[head], placed[head])
	)
		head += 1;
	let tail = 0;
	while (
		tail < written.length - head &&
		tail < placed.length - head &&
		same(written[written.length - 1 - tail], placed[placed.length - 1 - tail])
	)
		tail += 1;
	return {
		removed: written.slice(head, written.length - tail),
		added: placed.slice(head, placed.length - tail),
	};
};

const imageMarkdown = (node: PmNode, markers?: Markers) =>
	serializeBlock(schema.nodes.paragraph.create(null, node.mark([])), markers);

const altMarkdown = (node: PmNode, markers?: Markers) =>
	imageMarkdown(
		schema.nodes.inlineImage.create({ url: "x", alt: node.attrs.alt }),
		markers,
	).slice(2, -4);

function* altOnly(raw: string, node: PmNode, markers?: Markers) {
	const alt = altMarkdown(node, markers);
	for (let end = raw.indexOf("]("); end > 1; end = raw.indexOf("](", end + 1))
		yield `![${alt}${raw.slice(end)}`;
}

function* candidates(
	{ source, range, map, markers }: ImageSplice,
	removed: Written | undefined,
	added: Placed | undefined,
) {
	const edit = (edits: { from: number; to: number; text: string }[]) => {
		let out = source.slice(range.from, range.to);
		for (const { from, to, text } of [...edits].sort((a, b) => b.from - a.from))
			out = out.slice(0, from - range.from) + text + out.slice(to - range.from);
		return out;
	};
	const cut = removed && { from: removed.start, to: removed.end, text: "" };
	if (!added) {
		if (cut) yield edit([cut]);
		return;
	}
	const text = imageMarkdown(added.node, markers);
	if (removed && cut && removed.at === added.at) {
		const raw = source.slice(removed.start, removed.end);
		if (
			removed.image.url === added.node.attrs.url &&
			(removed.image.title ?? null) === added.node.attrs.title
		)
			for (const kept of altOnly(raw, added.node, markers))
				yield edit([{ ...cut, text: kept }]);
		yield edit([{ ...cut, text }]);
	}
	for (const at of offsetsAt(map, added.at)) {
		if (at < range.from || at > range.to) continue;
		if (cut && at > cut.from && at < cut.to) continue;
		const insert = { from: at, to: at, text };
		yield edit(cut ? [cut, insert] : [insert]);
	}
}

export const spliceImages = (
	splice: ImageSplice,
	fits: (slice: string) => boolean,
): string | null => {
	const { removed, added } = changed(
		writtenImages(splice.children),
		placedImages(splice.leaf),
	);
	if (removed.length > 1 || added.length > 1) return null;
	if (!removed.length && !added.length) return null;
	if (removed[0] && removed[0].start < 0) return null;
	for (const slice of candidates(splice, removed[0], added[0]))
		if (fits(slice)) return slice;
	return null;
};
