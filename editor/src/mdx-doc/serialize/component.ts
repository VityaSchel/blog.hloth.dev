import type { RootContent } from "mdast";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { blocksFrom, BLOCK_TYPES, HIDDEN_TYPES } from "../from-mdast";
import { childrenOf, contentBlocks, hasBlankCaption } from "../to-mdast";
import { isComponentBlock } from "../schema";
import { isTightAlbum } from "./albums";
import { nodeHash } from "../hash";
import { alignBlocks } from "./align";
import { serializeBlock } from "./block";
import { span } from "./edits";
import { openingOf, reopening, type Opening } from "./opening";
import { spliceLine } from "./line";
import { fitsOneLine, lineElement, type LineBlock } from "../line";
import { indentFollowing, indentLines, lineIndent } from "./indent";
import { markersOf, type Markers } from "./markers";
import { spliceNestedText } from "./nested-text";
import { spliceTextBlock } from "./text-splice";
import { separateList, type Joined } from "./list-join";
import { joinedText, splitText } from "./joins";
import type { ItemTexts } from "./item-texts";

const ownIndent = (source: string, offset: number): string | null => {
	const indent = lineIndent(source, offset);
	return /^[\t ]*$/.test(indent) ? indent : null;
};

const childIndent = (
	source: string,
	children: RootContent[],
	parentStart: number,
): string => {
	if (!children.length) return `${ownIndent(source, parentStart) ?? ""}\t`;
	for (const child of children) {
		const indent = ownIndent(source, span(child).start);
		if (indent) return indent;
	}
	return "";
};

const BLANK_LINE = /\n[\t ]*\n/;

const tightSiblings = (source: string, children: RootContent[]) =>
	children.every(
		(child, index) =>
			index === 0 ||
			!BLANK_LINE.test(
				source.slice(span(children[index - 1]).end, span(child).start),
			),
	);

const childrenText = (
	node: PmNode,
	mdast: MdxJsxFlowElement,
	source: string,
	openEnd: number,
	closeStart: number,
	markers: Markers,
	moved?: ItemTexts,
): string => {
	const serialize = (child: PmNode) => serializeBlock(child, markers);
	const fresh = (child: PmNode) => moved?.(child) ?? serialize(child);
	const current = contentBlocks(node);
	const originalNodes = blocksFrom(mdast.children, { source });
	let before: Joined | null = null;
	const separated = (child: PmNode, text: string, own = "") => {
		const joined = separateList(before, { node: child, text, indent: own });
		before = { node: child, text: joined, indent: own };
		return joined;
	};
	if (mdast.children.some((child) => !BLOCK_TYPES.has(child.type))) {
		const unchanged =
			current.length === originalNodes.length &&
			current.every(
				(child, index) => nodeHash(child) === nodeHash(originalNodes[index]),
			);
		if (unchanged) return source.slice(openEnd, closeStart);
		return current
			.map((child) => separated(child, serialize(child)))
			.join("\n\n");
	}
	const originals = mdast.children.filter(
		(child) => !HIDDEN_TYPES.has(child.type),
	);
	const pairs = alignBlocks(current, originalNodes);
	const ends = [openEnd, ...originals.map((child) => span(child).end)];
	const parentStart = span(mdast).start;
	const indent = childIndent(source, originals, parentStart);
	const tight = tightSiblings(source, originals);
	const taken = new Set(pairs.flatMap((pair) => (pair ? [pair.index] : [])));
	const splitOff = (child: PmNode, index: number) => {
		const prior = index > 0 ? pairs[index - 1] : null;
		if (!prior) return null;
		const original = originals[prior.index];
		const text = splitText(child, current[index - 1], original, source);
		const own = ownIndent(source, span(original).start) ?? indent;
		return text && own + separated(child, text, own);
	};
	const parts = current.map((child, index) => {
		const joined =
			index > 0 &&
			tight &&
			isComponentBlock(child) &&
			isComponentBlock(current[index - 1]);
		const lead = index ? (joined ? "\n" : "\n\n") : "\n";
		const pair = pairs[index];
		const split = pair ? null : splitOff(child, index);
		if (split) return lead + split;
		if (!pair)
			return lead + indentLines(separated(child, fresh(child)), indent);
		const original = originals[pair.index];
		const { start, end } = span(original);
		const own = ownIndent(source, start) ?? indent;
		const gap =
			(index === 0) === (pair.index === 0)
				? source.slice(ends[pair.index], start)
				: lead + own;
		if (pair.kind === "same")
			return gap + separated(child, source.slice(start, end), own);
		const next = originals[pair.index + 1];
		const spliced =
			(taken.has(pair.index + 1)
				? null
				: joinedText(child, original, next, source)) ??
			spliceNode(child, original, source, markers, moved);
		return (
			gap +
			(spliced
				? separated(child, spliced, own)
				: indentFollowing(separated(child, serialize(child)), own))
		);
	});
	const closingGap = originals.length
		? source.slice(ends[ends.length - 1], closeStart)
		: `\n${ownIndent(source, parentStart) ?? ""}`;
	return parts.join("") + closingGap;
};

const reopened = (
	node: PmNode,
	tag: Opening,
	indent: string,
	markers: Markers,
): string | null => {
	if (!/^\t*$/.test(indent)) return null;
	const separator = isTightAlbum(node) ? "\n" : "\n\n";
	const children = childrenOf(node)
		.map((child) => serializeBlock(child, markers))
		.join(separator);
	const canonical = `>\n${indentLines(children, "\t")}\n${tag.closing}`;
	if (!serializeBlock(node, markers).endsWith(canonical)) return null;
	return `${tag.head}${reopening(tag)}>\n${indentLines(children, `${indent}\t`)}\n${indent}${tag.closing}`;
};

export const spliceNode = (
	node: PmNode,
	mdast: RootContent,
	source: string,
	fallback?: Markers,
	moved?: ItemTexts,
): string | null => {
	const element = lineElement(mdast);
	const markers = markersOf([mdast], source, fallback);
	if (node.isTextblock && !element)
		return spliceTextBlock(node, mdast, source, markers);
	if (!isComponentBlock(node))
		return spliceNestedText(node, mdast, source, markers);
	if (element)
		return spliceLine(node, mdast as LineBlock, element, source, markers);
	if (mdast.type !== "mdxJsxFlowElement" || fitsOneLine(node)) return null;
	const tag = openingOf(node, mdast, source);
	if (!tag) return null;
	const { head, gap, selfClosing, openEnd, closeStart, closing } = tag;
	const caption = hasBlankCaption(node);
	if (caption || node.content.size === 0) {
		if (selfClosing) return `${head}${gap}/>`;
		if (!caption && mdast.children.length === 0)
			return `${head}${gap}>${source.slice(openEnd, closeStart)}${closing}`;
		return `${head}${gap || " "}/>`;
	}
	if (selfClosing)
		return reopened(node, tag, lineIndent(source, tag.start), markers);
	const inner = childrenText(
		node,
		mdast,
		source,
		openEnd,
		closeStart,
		markers,
		moved,
	);
	return `${head}${gap}>${inner}${closing}`;
};
