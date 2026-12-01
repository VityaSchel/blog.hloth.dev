import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../attributes";
import { isAlbumName, isAlbumTag } from "./albums";
import { applyEdits, attributeEdits, span } from "./edits";

export type Opening = {
	start: number;
	head: string;
	gap: string;
	selfClosing: boolean;
	openEnd: number;
	closeStart: number;
	closing: string;
};

const fits = (node: PmNode, tag: string) =>
	tag === node.attrs.name || (isAlbumTag(tag) && isAlbumName(node));

export const openingOf = (
	node: PmNode,
	element: MdxJsxFlowElement | MdxJsxTextElement,
	source: string,
): Opening | null => {
	const { start, end } = span(element);
	if (start < 0 || !element.name || !fits(node, element.name)) return null;
	const name = String(node.attrs.name);
	const nameEnd = start + 1 + element.name.length;
	const attributes = attributeEdits(
		jsxAttributes(node),
		element,
		source,
		nameEnd,
	);
	if (!attributes) return null;
	let tagEnd = attributes.lastEnd;
	while (/\s/.test(source[tagEnd] ?? "")) tagEnd += 1;
	const selfClosing = source.startsWith("/>", tagEnd);
	if (!selfClosing && source[tagEnd] !== ">") return null;
	const closed = `</${element.name}>`;
	const closeStart = end - closed.length;
	if (!selfClosing && source.slice(closeStart, end) !== closed) return null;
	const head = applyEdits(source, start, attributes.lastEnd, attributes.edits);
	const bared =
		isAlbumName(node) &&
		element.attributes.length > 0 &&
		!jsxAttributes(node).length;
	return {
		start,
		head: `<${name}${head.slice(1 + element.name.length)}`,
		gap: bared ? "" : source.slice(attributes.lastEnd, tagEnd),
		selfClosing,
		openEnd: tagEnd + (selfClosing ? 2 : 1),
		closeStart,
		closing: `</${name}>`,
	};
};

export const reopening = ({ gap, selfClosing }: Opening) =>
	selfClosing && !gap.includes("\n") ? "" : gap;
