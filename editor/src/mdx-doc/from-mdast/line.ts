import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema, componentNodeName } from "../schema";
import { fromMdastAttributes } from "../attributes";
import { lineDepth, lineElement, type LineBlock } from "../line";
import { inlineFrom } from "./inline";
import { sourceAttrs, type Context } from "./context";

export const lineComponent = (
	node: LineBlock,
	context: Context,
): PmNode | null => {
	const element = lineElement(node);
	if (!element?.name) return null;
	const type = schema.nodes[componentNodeName(element.name)];
	const phrasing = inlineFrom(element.children, context);
	const children = element.children.length
		? [schema.nodes.paragraph.create(null, phrasing)]
		: [];
	if (!type.validContent(Fragment.from(children))) return null;
	return type.create(
		{
			name: element.name,
			attributes: fromMdastAttributes(element.attributes),
			oneLine: lineDepth(node),
			...sourceAttrs(node),
		},
		children,
	);
};
