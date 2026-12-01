import type { PhrasingContent, RootContent } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import type { Baseline, BaselineBlock } from "../baseline";
import { nodeHash } from "../hash";
import { sourceText } from "../glyphs";
import { span } from "./edits";
import { parserLike } from "./parse-block";
import { offsetsAt, sourceMap } from "./source-map";

type Content = { children: PhrasingContent[]; start: number; end: number };

const contentOf = (mdast: RootContent | undefined): Content | null => {
	if (mdast?.type !== "paragraph" && mdast?.type !== "heading") return null;
	const { children } = mdast;
	const start = children.length ? span(children[0]).start : -1;
	const end = children.length ? span(children[children.length - 1]).end : -1;
	return start < 0 || end < 0 ? null : { children, start, end };
};

const textOf = (content: Content, source: string) =>
	sourceMap(content.children, source).text;

const readsAs = (node: PmNode, text: string, source: string) => {
	const parsed = parserLike(node, source)(text);
	return parsed && nodeHash(parsed.node) === nodeHash(node) ? text : null;
};

export const joinedText = (
	node: PmNode,
	first: RootContent,
	second: RootContent | undefined,
	source: string,
): string | null => {
	const head = contentOf(first);
	const tail = contentOf(second);
	if (!node.isTextblock || !head || !tail) return null;
	if (sourceText(node) !== textOf(head, source) + textOf(tail, source))
		return null;
	const { start, end } = span(first);
	const text =
		source.slice(start, head.end) +
		source.slice(tail.start, tail.end) +
		source.slice(head.end, end);
	return readsAs(node, text, source);
};

export const splitText = (
	node: PmNode,
	before: PmNode,
	original: RootContent | undefined,
	source: string,
): string | null => {
	const content = contentOf(original);
	const tail = sourceText(node);
	if (!node.isTextblock || !before.isTextblock || !content || !tail)
		return null;
	const map = sourceMap(content.children, source);
	const head = sourceText(before);
	if (map.text !== head + tail) return null;
	const inside = map.offsets[head.length];
	const starts = offsetsAt(map, head.length).sort(
		(a, b) => Number(a === inside) - Number(b === inside),
	);
	for (const start of starts) {
		const text = source.slice(start, content.end);
		if (!/^\s/.test(text) && readsAs(node, text, source)) return text;
	}
	return null;
};

export type Neighbor = { node: PmNode; original?: BaselineBlock };

const followerOf = (baseline: Baseline, original: BaselineBlock) =>
	baseline.blocks.reduce<BaselineBlock | undefined>(
		(next, block) =>
			block.start >= original.end && (!next || block.start < next.start)
				? block
				: next,
		undefined,
	);

export const rejoinedText = (
	block: PmNode,
	baseline: Baseline,
	alive: Set<BaselineBlock>,
	original: BaselineBlock | undefined,
	before: Neighbor | null,
) => {
	if (!original)
		return before?.original
			? splitText(block, before.node, before.original.mdast, baseline.source)
			: null;
	const next = followerOf(baseline, original);
	return next && !alive.has(next)
		? joinedText(block, original.mdast, next.mdast, baseline.source)
		: null;
};
