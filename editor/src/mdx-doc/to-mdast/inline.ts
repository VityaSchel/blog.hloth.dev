import type { Html, PhrasingContent } from "mdast";
import type { Mark, Node as PmNode } from "prosemirror-model";
import { jsxAttributes, toMdastAttributes } from "../attributes";
import { sourceInline } from "../glyphs";
import { isComponentNode } from "../schema";
import { flattenFootnotes } from "../from-mdast/footnotes";
import { isEmptyParagraph } from "../normalize";

const wrap = (mark: Mark, children: PhrasingContent[]): PhrasingContent => {
	const attrs = mark.attrs;
	switch (mark.type.name) {
		case "strong":
			return { type: "strong", children };
		case "emphasis":
			return { type: "emphasis", children };
		case "strikethrough":
			return { type: "delete", children };
		case "link":
			return {
				type: "link",
				url: attrs.url,
				title: attrs.title,
				children,
			};
		case "linkReference":
			return {
				type: "linkReference",
				identifier: attrs.identifier,
				label: attrs.label ?? undefined,
				referenceType: attrs.referenceType,
				children,
			};
		default:
			return {
				type: "mdxJsxTextElement",
				name: attrs.name,
				attributes: toMdastAttributes(jsxAttributes(mark)),
				children,
			};
	}
};

const leaf = (node: PmNode): PhrasingContent => {
	if (node.isText) {
		const value = node.text ?? "";
		return node.marks.some((mark) => mark.type.name === "code")
			? { type: "inlineCode", value }
			: { type: "text", value };
	}
	if (node.type.name === "jsxInline" || isComponentNode(node.type.name))
		return {
			type: "mdxJsxTextElement",
			name: node.attrs.name,
			attributes: toMdastAttributes(jsxAttributes(node)),
			children: [],
		};
	switch (node.type.name) {
		case "hardBreak":
			return { type: "break" };
		case "inlineImage":
			return {
				type: "image",
				url: node.attrs.url,
				alt: node.attrs.alt,
				title: node.attrs.title,
			};
		case "footnoteReference":
			return {
				type: "footnoteReference",
				identifier: node.attrs.identifier,
				label: node.attrs.label ?? undefined,
			};
		default:
			return { type: "html", value: node.attrs.value } satisfies Html;
	}
};

const wrappingMarks = (node: PmNode): readonly Mark[] =>
	node.marks.filter((mark) => mark.type.name !== "code");

const runEnd = (nodes: PmNode[], start: number, mark: Mark): number => {
	let end = start;
	while (
		end < nodes.length &&
		nodes[end].marks.some((candidate) => candidate.eq(mark))
	)
		end += 1;
	return end;
};

const outermost = (
	nodes: PmNode[],
	start: number,
	candidates: readonly Mark[],
) =>
	candidates.reduce((best, mark) => {
		const end = runEnd(nodes, start, mark);
		const bestEnd = runEnd(nodes, start, best);
		if (end !== bestEnd) return end > bestEnd ? mark : best;
		return mark.type.name === "jsx" ? mark : best;
	});

export const phrasingFrom = (input: PmNode[]): PhrasingContent[] => {
	const nodes = sourceInline(input);
	const out: PhrasingContent[] = [];
	let index = 0;
	while (index < nodes.length) {
		const candidates = wrappingMarks(nodes[index]);
		if (!candidates.length) {
			out.push(leaf(nodes[index]));
			index += 1;
			continue;
		}
		const mark = outermost(nodes, index, candidates);
		const end = runEnd(nodes, index, mark);
		const run = nodes
			.slice(index, end)
			.map((node) =>
				node.mark(node.marks.filter((candidate) => !candidate.eq(mark))),
			);
		out.push(wrap(mark, phrasingFrom(run)));
		index = end;
	}
	return out;
};

export const childrenOf = (node: PmNode): PmNode[] => {
	const children: PmNode[] = [];
	node.forEach((child) => children.push(child));
	return flattenFootnotes(children);
};

export const contentBlocks = (node: PmNode) =>
	childrenOf(node).filter((child) => !isEmptyParagraph(child));

export const hasBlankCaption = (node: PmNode) =>
	node.type.spec.content === "paragraph?" && contentBlocks(node).length === 0;
