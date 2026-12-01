import type { PhrasingContent, RootContent } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../hash";
import { sourceText } from "../glyphs";
import { span } from "./edits";
import { inlineMarkdown } from "./inline-markdown";
import type { Markers } from "./markers";
import { parserLike, type Parsed } from "./parse-block";
import { keepsShape } from "./shape";
import { sourceMap, type SourceMap } from "./source-map";

type Change = { from: number; to: number; inserted: string };
type Range = { from: number; to: number };

const ESCAPABLE = /[\\`*_[\]<>{}~&|]/g;

const changesBetween = (before: string, after: string): Change[] => {
	const limit = Math.min(before.length, after.length);
	let prefix = 0;
	while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
	let suffix = 0;
	while (
		suffix < limit - prefix &&
		before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
	)
		suffix += 1;
	const delta = after.length - before.length;
	const changes: Change[] = [];
	const removed = before.length - suffix - prefix;
	const added = after.length - suffix - prefix;
	const lowest =
		removed === 0 || added === 0 ? Math.max(0, prefix - 32) : prefix;
	for (let at = prefix; at >= lowest; at -= 1) {
		const to = at + removed;
		if (before.slice(to) === after.slice(to + delta))
			changes.push({ from: at, to, inserted: after.slice(at, at + added) });
	}
	return changes;
};

const offsetsAt = ({ offsets, edges }: SourceMap, index: number) => {
	const before = offsets[index - 1] ?? -1;
	return [
		...new Set([
			before < 0 ? -1 : before + 1,
			offsets[index] ?? -1,
			...(edges.get(index) ?? []),
		]),
	].filter((offset) => offset >= 0);
};

const emptiesLink = (source: string, start: number, end: number) =>
	source[start - 1] === "[" && source[end] === "]";

const placesOf = (
	map: SourceMap,
	change: Change,
	source: string,
	range: Range,
) =>
	offsetsAt(map, change.from)
		.flatMap((start) =>
			offsetsAt(map, change.to).map((end) => ({ start, end })),
		)
		.filter(
			({ start, end }) =>
				end >= start &&
				start >= range.from &&
				end <= range.to &&
				(change.inserted || !emptiesLink(source, start, end)),
		)
		.sort((a, b) => a.end - a.start - (b.end - b.start));

const textsFor = (
	node: PmNode,
	{ from, inserted }: Change,
	markers?: Markers,
) => {
	const markdown = inlineMarkdown(node, from, from + inserted.length, markers);
	const escaped = inserted.replace(ESCAPABLE, "\\$&");
	return new Set([inserted, escaped, ...markdown]);
};

type Block = {
	node: PmNode;
	mdast: RootContent;
	reparse: (slice: string) => Parsed | null;
};

export const spliceText = (
	block: Block,
	leaf: PmNode,
	children: PhrasingContent[],
	source: string,
	range: Range,
	markers?: Markers,
): string | null => {
	const map = sourceMap(children, source);
	const after = sourceText(leaf);
	if (map.text === after) return null;
	const target = nodeHash(block.node);
	for (const change of changesBetween(map.text, after)) {
		const places = placesOf(map, change, source, range);
		for (const text of textsFor(leaf, change, markers))
			for (const { start, end } of places) {
				const slice =
					source.slice(range.from, start) + text + source.slice(end, range.to);
				const parsed = block.reparse(slice);
				if (
					parsed &&
					nodeHash(parsed.node) === target &&
					keepsShape(block.mdast, parsed.mdast)
				)
					return slice;
			}
	}
	return null;
};

export const spliceTextBlock = (
	node: PmNode,
	mdast: RootContent,
	source: string,
	markers?: Markers,
): string | null => {
	if (mdast.type !== "paragraph" && mdast.type !== "heading") return null;
	const { start, end } = span(mdast);
	if (start < 0) return null;
	return spliceText(
		{ node, mdast, reparse: parserLike(node) },
		node,
		mdast.children,
		source,
		{ from: start, to: end },
		markers,
	);
};
