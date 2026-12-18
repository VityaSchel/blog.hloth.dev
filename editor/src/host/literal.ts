import type { Expression } from "estree";
import { visit } from "unist-util-visit";
import { parseMdx } from "../mdx-doc/processor";

const evaluate = (node: Expression): unknown => {
	switch (node.type) {
		case "Literal":
			return node.value;
		case "TemplateLiteral":
			return node.expressions.length
				? undefined
				: node.quasis.map((quasi) => quasi.value.cooked ?? "").join("");
		case "UnaryExpression": {
			const value = evaluate(node.argument);
			if (node.operator === "-") return -(value as number);
			if (node.operator === "+") return +(value as number);
			if (node.operator === "!") return !value;
			return undefined;
		}
		case "BinaryExpression": {
			const left = evaluate(node.left as Expression) as number;
			const right = evaluate(node.right) as number;
			if (node.operator === "+") return left + right;
			if (node.operator === "-") return left - right;
			if (node.operator === "*") return left * right;
			if (node.operator === "/") return left / right;
			return undefined;
		}
		case "ArrayExpression":
			return node.elements.map((element) =>
				element && element.type !== "SpreadElement"
					? evaluate(element)
					: undefined,
			);
		case "ObjectExpression":
			return Object.fromEntries(
				node.properties.flatMap((property) =>
					property.type === "Property" &&
					property.key.type === "Identifier" &&
					property.value.type !== "AssignmentPattern"
						? [[property.key.name, evaluate(property.value as Expression)]]
						: [],
				),
			);
		default:
			return undefined;
	}
};

export const literalValue = (expression: string): unknown => {
	let value: unknown;
	visit(parseMdx(`<X a={${expression}} />`), "mdxJsxFlowElement", (node) => {
		const estree = node.attributes[0]?.value;
		if (typeof estree === "string" || !estree?.data?.estree) return;
		const statement = estree.data.estree.body[0];
		if (statement?.type === "ExpressionStatement")
			value = evaluate(statement.expression);
	});
	return value;
};
