import { visit } from "unist-util-visit";
import type { Root } from "mdast";
import type { Program } from "estree";

type AttributeValue =
	| string
	| null
	| { type: string; value?: string; data?: { estree?: Program | null } };

type Offset = { offset?: number };

export type JsxAttributeNode = {
	name?: string;
	value?: AttributeValue;
	position?: { start: Offset; end: Offset };
};

type JsxNode = { attributes?: JsxAttributeNode[] };

const describeExpression = (estree: Program | null | undefined): string => {
	const expression = estree?.body[0];
	if (expression?.type !== "ExpressionStatement") return "expression";
	switch (expression.expression.type) {
		case "Literal":
			return `literal:${String(expression.expression.value)}`;
		case "Identifier":
			return `identifier:${expression.expression.name}`;
		default:
			return `expression:${expression.expression.type}`;
	}
};

const describeAttribute = (value: AttributeValue): string => {
	if (value === null) return "true";
	if (typeof value === "string") return `string:${value}`;
	return describeExpression(value.data?.estree);
};

export const attributeEntries = (attributes: JsxAttributeNode[]) =>
	attributes.map(
		(attribute) =>
			`${attribute.name ?? "…spread"}=${describeAttribute(attribute.value ?? null)}`,
	);

type Payload = { prose: string[]; attributes: string[] };

export const payloadOf = (tree: Root): Payload => {
	const prose: string[] = [];
	const attributes: string[] = [];
	visit(tree, (node) => {
		if (
			node.type === "text" ||
			node.type === "inlineCode" ||
			node.type === "code"
		)
			prose.push(node.value);
		else if (node.type.startsWith("mdxJsx"))
			attributes.push(...attributeEntries((node as JsxNode).attributes ?? []));
	});
	return { prose, attributes };
};
