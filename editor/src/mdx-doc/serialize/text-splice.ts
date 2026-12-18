import type { PhrasingContent, RootContent } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../hash";
import { sourceText } from "../glyphs";
import { span } from "./edits";
import { inlineMarkdown } from "./inline-markdown";
import type { Markers } from "./markers";
import { parserLike, type Parsed } from "./parse-block";
import { shapeFit } from "./shape";
import { offsetsAt, sourceMap, type SourceMap } from "./source-map";
import { spliceImages } from "./image-splice";

type Change = { from: number; to: number; inserted: string };
type Range = { from: number; to: number };

const ESCAPABLE = /[\\`*_[\]<>{}~&|]/g;

const EDGE_BREAK = /^\r?\n|\r?\n$/;

const EDGE_SPACE = /^&#x20;|&#x20;$/g;

const SPACE_REFERENCE = "&#x20;";

const plainSpaced = (slice: string, from: number, to: number) => {
	const head = slice.slice(0, from);
	const tail = slice.slice(to);
	const heads = head.endsWith(SPACE_REFERENCE)
		? [`${head.slice(0, -SPACE_REFERENCE.length)} `, head]
		: [head];
	const tails = tail.startsWith(SPACE_REFERENCE)
		? [` ${tail.slice(SPACE_REFERENCE.length)}`, tail]
		: [tail];
	return heads
		.flatMap((before) =>
			tails.map((after) => before + slice.slice(from, to) + after),
		)
		.filter((candidate) => candidate !== slice);
};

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

const placesOf = (map: SourceMap, change: Change, range: Range) =>
	offsetsAt(map, change.from)
		.flatMap((start) =>
			offsetsAt(map, change.to).map((end) => ({ start, end })),
		)
		.filter(
			({ start, end }) =>
				end >= start && start >= range.from && end <= range.to,
		)
		.sort((a, b) => a.end - a.start - (b.end - b.start));

const textsFor = (
	node: PmNode,
	{ from, inserted }: Change,
	markers?: Markers,
) => {
	const markdown = inlineMarkdown(node, from, from + inserted.length, markers);
	const escaped = inserted.replace(ESCAPABLE, "\\$&");
	const spaced = markdown.map((text) => text.replace(EDGE_SPACE, " "));
	return new Set([inserted, escaped, ...spaced, ...markdown]);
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
	const target = nodeHash(block.node);
	const fitOf = (slice: string) => {
		const parsed = block.reparse(slice);
		if (!parsed || nodeHash(parsed.node) !== target) return null;
		return shapeFit(block.mdast, parsed.mdast);
	};
	if (map.text === after)
		return spliceImages(
			{ leaf, children, source, range, map, markers },
			(slice) => fitOf(slice) === "kept",
		);
	let emptied: string | null = null;
	for (const change of changesBetween(map.text, after)) {
		const places = placesOf(map, change, range);
		for (const text of textsFor(leaf, change, markers))
			for (const { start, end } of places) {
				const slice =
					source.slice(range.from, start) + text + source.slice(end, range.to);
				const fit = fitOf(slice);
				const at = start - range.from;
				if (fit === "kept")
					return (
						plainSpaced(slice, at, at + text.length).find(
							(candidate) => fitOf(candidate) === "kept",
						) ?? slice
					);
				if (fit === "emptied") emptied ??= slice;
			}
	}
	return EDGE_BREAK.test(after) ? emptied : null;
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
		{ node, mdast, reparse: parserLike(node, source) },
		node,
		mdast.children,
		source,
		{ from: start, to: end },
		markers,
	);
};
