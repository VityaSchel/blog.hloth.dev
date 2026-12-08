import type { FootnoteDefinition, PhrasingContent, RootContent } from "mdast";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema, componentNodeName, isComponentNode } from "../schema";
import { fromMdastAttributes } from "../attributes";
import { inlineFrom } from "./inline";
import { lineComponent } from "./line";
import { buildTable, isHeadless } from "../table";
import { rawSource, sourceAttrs, type Context } from "./context";

export const HIDDEN_TYPES = new Set(["yaml", "mdxjsEsm", "definition"]);

export const BLOCK_TYPES = new Set([
	"paragraph",
	"heading",
	"thematicBreak",
	"blockquote",
	"list",
	"listItem",
	"table",
	"tableRow",
	"tableCell",
	"code",
	"yaml",
	"definition",
	"footnoteDefinition",
	"mdxjsEsm",
	"mdxJsxFlowElement",
	"mdxFlowExpression",
]);

const HR_VARIANTS: Record<string, string> = {
	"***": "asterisks",
	"---": "dashes",
};

const unknownBlock = (node: RootContent, context: Context) =>
	schema.nodes.unknownBlock.create({
		mdastType: node.type,
		value: rawSource(context, node),
		...sourceAttrs(node),
	});

const convert = (node: RootContent, context: Context): PmNode => {
	switch (node.type) {
		case "paragraph":
			return (
				lineComponent(node, context) ??
				schema.nodes.paragraph.create(
					sourceAttrs(node),
					inlineFrom(node.children, context),
				)
			);
		case "heading":
			return (
				lineComponent(node, context) ??
				schema.nodes.heading.create(
					{ depth: node.depth, ...sourceAttrs(node) },
					inlineFrom(node.children, context),
				)
			);
		case "blockquote":
			return schema.nodes.blockquote.create(
				sourceAttrs(node),
				blocksFrom(node.children, context),
			);
		case "code":
			return schema.nodes.codeBlock.create(
				{
					lang: node.lang ?? null,
					meta: node.meta ?? null,
					...sourceAttrs(node),
				},
				node.value ? [schema.text(node.value)] : [],
			);
		case "list":
			return schema.nodes.list.create(
				{
					ordered: node.ordered ?? false,
					start: node.start ?? null,
					spread: node.spread ?? false,
					...sourceAttrs(node),
				},
				node.children.map((item) => convert(item, context)),
			);
		case "listItem":
			return schema.nodes.listItem.create(
				{ checked: node.checked ?? null, spread: node.spread ?? false },
				blocksFrom(node.children, context),
			);
		case "thematicBreak":
			return schema.nodes.thematicBreak.create({
				...sourceAttrs(node),
				variant: HR_VARIANTS[rawSource(context, node)] ?? null,
			});
		case "table": {
			const header = !isHeadless(node);
			const rows = node.children.slice(header ? 0 : 1);
			return buildTable(
				sourceAttrs(node),
				node.align ?? [],
				rows.map((row) =>
					row.children.map((cell) => inlineFrom(cell.children, context)),
				),
				header,
			);
		}
		case "mdxJsxFlowElement":
			return componentBlock(node, context);
		default:
			return unknownBlock(node, context);
	}
};

const componentBlock = (
	node: Extract<RootContent, { type: "mdxJsxFlowElement" }>,
	context: Context,
): PmNode => {
	const attrs = {
		name: node.name,
		attributes: fromMdastAttributes(node.attributes),
		...sourceAttrs(node),
	};
	const children = blocksFrom(node.children, context);
	const typeName = node.name ? componentNodeName(node.name) : "";
	if (isComponentNode(typeName)) {
		const type = schema.nodes[typeName];
		if (type.isInline)
			return schema.nodes.paragraph.create(
				sourceAttrs(node),
				type.create(attrs),
			);
		if (type.isAtom) return type.create(attrs);
		if (type.validContent(Fragment.from(children)))
			return type.create(attrs, children);
	}
	return schema.nodes.jsxBlock.create(
		{ ...attrs, selfClosing: !children.length },
		children,
	);
};

const definitionFrom = (node: FootnoteDefinition, context: Context): PmNode => {
	const children = blocksFrom(node.children, context);
	if (children.some((child) => child.type !== schema.nodes.paragraph))
		return unknownBlock(node, context);
	return schema.nodes.footnoteDefinition.create(
		{
			identifier: node.identifier,
			label: node.label ?? null,
			...sourceAttrs(node),
		},
		children.length ? children : schema.nodes.paragraph.create(),
	);
};

export const blocksFrom = (
	children: RootContent[],
	context: Context,
	root = false,
): PmNode[] => {
	const blocks: PmNode[] = [];
	let phrasing: PhrasingContent[] = [];
	const flush = () => {
		if (!phrasing.length) return;
		blocks.push(
			schema.nodes.paragraph.create(null, inlineFrom(phrasing, context)),
		);
		phrasing = [];
	};
	for (const child of children) {
		if (HIDDEN_TYPES.has(child.type)) continue;
		if (root && child.type === "footnoteDefinition") {
			flush();
			blocks.push(definitionFrom(child, context));
		} else if (BLOCK_TYPES.has(child.type)) {
			flush();
			blocks.push(convert(child, context));
		} else phrasing.push(child as PhrasingContent);
	}
	flush();
	return blocks;
};
