import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../attributes";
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

export const openingOf = (
	node: PmNode,
	element: MdxJsxFlowElement | MdxJsxTextElement,
	source: string,
): Opening | null => {
	const { start, end } = span(element);
	if (start < 0 || !element.name || element.name !== node.attrs.name)
		return null;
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
	const closing = `</${element.name}>`;
	const closeStart = end - closing.length;
	if (!selfClosing && source.slice(closeStart, end) !== closing) return null;
	return {
		start,
		head: applyEdits(source, start, attributes.lastEnd, attributes.edits),
		gap: source.slice(attributes.lastEnd, tagEnd),
		selfClosing,
		openEnd: tagEnd + (selfClosing ? 2 : 1),
		closeStart,
		closing,
	};
};

export const reopening = ({ gap, selfClosing }: Opening) =>
	selfClosing && !gap.includes("\n") ? "" : gap;
