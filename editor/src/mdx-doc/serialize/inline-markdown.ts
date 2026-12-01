import { Fragment, type Mark, type Node as PmNode } from "prosemirror-model";
import { sourceOf } from "../glyphs";
import { schema } from "../schema";
import { serializeBlock } from "./block";
import type { Markers } from "./markers";

const textSlice = (node: PmNode, from: number, to: number) => {
	const { length } = sourceOf(node);
	if (from <= 0 && to >= length) return node;
	if (schema.marks.glyph.isInSet(node.marks)) return null;
	return node.cut(Math.max(0, from), Math.min(length, to));
};

const inlineSlice = (block: PmNode, from: number, to: number) => {
	const nodes: (PmNode | null)[] = [];
	let at = 0;
	block.forEach((child) => {
		const start = at;
		if (!child.isText) {
			if (start > from && start < to) nodes.push(child);
			return;
		}
		at += sourceOf(child).length;
		if (start < to && at > from)
			nodes.push(textSlice(child, from - start, to - start));
	});
	return nodes;
};

const marksAround = (block: PmNode, from: number, to: number) => {
	const [near] =
		from > 0
			? inlineSlice(block, from - 1, from)
			: inlineSlice(block, to, to + 1);
	return near?.marks ?? [];
};

const without = (node: PmNode, marks: readonly Mark[]) =>
	node.mark(node.marks.filter((mark) => !mark.isInSet(marks)));

export const inlineMarkdown = (
	block: PmNode,
	from: number,
	to: number,
	markers?: Markers,
): string[] => {
	const nodes = from < to ? inlineSlice(block, from, to) : [];
	if (!nodes.length || !nodes.every((node) => node !== null)) return [];
	const around = marksAround(block, from, to);
	return [nodes, nodes.map((node) => without(node, around))].map((content) =>
		serializeBlock(
			schema.nodes.paragraph.create(null, Fragment.fromArray(content)),
			markers,
		),
	);
};
