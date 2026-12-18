import type { MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../schema";
import { nodeHash } from "../hash";
import { inlineFrom } from "../from-mdast";
import { smartBlock } from "../glyphs";
import { contentBlocks } from "../to-mdast";
import { fitsOneLine, type LineBlock } from "../line";
import { serializeBlock } from "./block";
import { span } from "./edits";
import { indentLines, lineIndent } from "./indent";
import { openingOf, reopening, type Opening } from "./opening";
import type { Markers } from "./markers";
import { parserLike } from "./parse-block";
import { spliceText } from "./text-splice";

const flowText = (
	node: PmNode,
	tag: Opening,
	indent: string,
	markers: Markers,
) => {
	const children = contentBlocks(node)
		.map((child) => serializeBlock(child, markers))
		.join("\n\n");
	const body = children ? `\n${indentLines(children, `${indent}\t`)}` : "";
	return `${tag.head}${reopening(tag)}>${body}\n${indent}${tag.closing}`;
};

const lineText = (
	node: PmNode,
	block: LineBlock,
	element: MdxJsxTextElement,
	tag: Opening,
	source: string,
	markers: Markers,
	frame: { prefix: string; suffix: string },
) => {
	const paragraph = node.firstChild;
	if (!paragraph && tag.selfClosing) return `${tag.head}${tag.gap}/>`;
	if (!paragraph)
		return element.children.length
			? `${tag.head}${tag.gap || " "}/>`
			: `${tag.head}${tag.gap}>${tag.closing}`;
	const head = `${tag.head}${reopening(tag)}>`;
	const original = smartBlock(
		schema.nodes.paragraph.create(
			null,
			inlineFrom(element.children, { source }),
		),
	);
	if (element.children.length && nodeHash(original) === nodeHash(paragraph))
		return `${head}${source.slice(tag.openEnd, tag.closeStart)}${tag.closing}`;
	const parse = parserLike(node, source);
	const spliced = element.children.length
		? spliceText(
				{
					node,
					mdast: block,
					reparse: (inner) =>
						parse(
							`${frame.prefix}${head}${inner}${tag.closing}${frame.suffix}`,
						),
				},
				paragraph,
				element.children,
				source,
				{ from: tag.openEnd, to: tag.closeStart },
				markers,
			)
		: null;
	return `${head}${spliced ?? serializeBlock(paragraph, markers)}${tag.closing}`;
};

export const spliceLine = (
	node: PmNode,
	block: LineBlock,
	element: MdxJsxTextElement,
	source: string,
	markers: Markers,
): string | null => {
	const tag = openingOf(node, element, source);
	if (!tag) return null;
	const { start, end } = span(block);
	if (!fitsOneLine(node))
		return flowText(node, tag, lineIndent(source, start), markers);
	const frame = {
		prefix: source.slice(start, tag.start),
		suffix: source.slice(span(element).end, end),
	};
	return (
		frame.prefix +
		lineText(node, block, element, tag, source, markers, frame) +
		frame.suffix
	);
};
