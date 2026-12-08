import type {
	BlockContent,
	Heading,
	DefinitionContent,
	RootContent,
	TableCell,
	TableRow,
} from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes, toMdastAttributes } from "../attributes";
import { childrenOf, hasBlankCaption, phrasingFrom } from "./inline";
import type { MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { isComponentBlock } from "../schema";
import { fitsOneLine } from "../line";
import { columnCount, hasHeader, rowsOf } from "../table";
import { isEmptyParagraph } from "../normalize";

type FlowContent = BlockContent | DefinitionContent;

const attributesOf = (node: PmNode) => toMdastAttributes(jsxAttributes(node));

const emptyRow = (width: number): TableRow => ({
	type: "tableRow",
	children: Array.from({ length: width }, () => ({
		type: "tableCell",
		children: [],
	})),
});

export const blockFrom = (node: PmNode): RootContent => {
	const children = childrenOf(node);
	if (isComponentBlock(node))
		return (
			lineFrom(node) ?? {
				type: "mdxJsxFlowElement",
				name: node.attrs.name,
				attributes: attributesOf(node),
				children: hasBlankCaption(node) ? [] : flowFrom(children),
			}
		);
	switch (node.type.name) {
		case "paragraph":
			return { type: "paragraph", children: phrasingFrom(children) };
		case "heading":
			return {
				type: "heading",
				depth: node.attrs.depth,
				children: phrasingFrom(children),
			};
		case "blockquote":
			return { type: "blockquote", children: flowFrom(children) };
		case "codeBlock":
			return {
				type: "code",
				lang: node.attrs.lang,
				meta: node.attrs.meta,
				value: node.textContent,
			};
		case "list":
			return {
				type: "list",
				ordered: node.attrs.ordered,
				start: node.attrs.start,
				spread: node.attrs.spread,
				children: children.map((item) => ({
					type: "listItem" as const,
					checked: item.attrs.checked,
					spread: item.attrs.spread,
					children: flowFrom(childrenOf(item)),
				})),
			};
		case "thematicBreak":
			return { type: "thematicBreak" };
		case "table":
			return {
				type: "table",
				align: node.attrs.align,
				children: [
					...(hasHeader(node) ? [] : [emptyRow(columnCount(node))]),
					...rowsOf(node).map((row): TableRow => ({
						type: "tableRow",
						children: childrenOf(row).map((cell): TableCell => ({
							type: "tableCell",
							children: phrasingFrom(childrenOf(cell)),
						})),
					})),
				],
			};
		case "footnoteDefinition":
			return {
				type: "footnoteDefinition",
				identifier: node.attrs.identifier,
				label: node.attrs.label ?? undefined,
				children: flowFrom(children),
			};
		default:
			return { type: "html", value: node.attrs.value };
	}
};

const lineFrom = (node: PmNode): RootContent | null => {
	if (!fitsOneLine(node)) return null;
	const element: MdxJsxTextElement = {
		type: "mdxJsxTextElement",
		name: node.attrs.name,
		attributes: attributesOf(node),
		children: node.firstChild ? phrasingFrom(childrenOf(node.firstChild)) : [],
	};
	const depth = node.attrs.oneLine as number;
	return depth
		? { type: "heading", depth: depth as Heading["depth"], children: [element] }
		: { type: "paragraph", children: [element] };
};

const withoutEmptyParagraphs = (nodes: PmNode[]) => {
	const kept = nodes.filter((node) => !isEmptyParagraph(node));
	return kept.length ? kept : nodes.slice(0, 1);
};

const flowFrom = (nodes: PmNode[]): FlowContent[] =>
	withoutEmptyParagraphs(nodes).map(blockFrom) as FlowContent[];
