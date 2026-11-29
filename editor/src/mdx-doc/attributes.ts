import type {
	MdxJsxAttribute,
	MdxJsxExpressionAttribute,
} from "mdast-util-mdx-jsx";
import type { Attrs } from "prosemirror-model";

export type JsxAttribute =
	| { kind: "boolean"; name: string }
	| { kind: "string"; name: string; value: string }
	| { kind: "expression"; name: string; value: string }
	| { kind: "spread"; value: string };

type MdastAttribute = MdxJsxAttribute | MdxJsxExpressionAttribute;

export const jsxAttributes = (owner: { attrs: Attrs }): JsxAttribute[] =>
	(owner.attrs.attributes as JsxAttribute[] | undefined) ?? [];

export const fromMdastAttributes = (
	attributes: MdastAttribute[],
): JsxAttribute[] =>
	attributes.map((attribute) => {
		if (attribute.type === "mdxJsxExpressionAttribute")
			return { kind: "spread", value: attribute.value };
		if (attribute.value === null || attribute.value === undefined)
			return { kind: "boolean", name: attribute.name };
		if (typeof attribute.value === "string")
			return { kind: "string", name: attribute.name, value: attribute.value };
		return {
			kind: "expression",
			name: attribute.name,
			value: attribute.value.value,
		};
	});

const REFERENCE = /&(?=#?[\dA-Za-z]+;)/g;

export const attributeLiteral = (value: string) =>
	value.replace(REFERENCE, "&amp;");

export const toMdastAttributes = (
	attributes: JsxAttribute[],
): MdastAttribute[] =>
	attributes.map((attribute) => {
		switch (attribute.kind) {
			case "spread":
				return { type: "mdxJsxExpressionAttribute", value: attribute.value };
			case "boolean":
				return { type: "mdxJsxAttribute", name: attribute.name, value: null };
			case "string":
				return {
					type: "mdxJsxAttribute",
					name: attribute.name,
					value: attributeLiteral(attribute.value),
				};
			case "expression":
				return {
					type: "mdxJsxAttribute",
					name: attribute.name,
					value: {
						type: "mdxJsxAttributeValueExpression",
						value: attribute.value,
					},
				};
		}
	});

const named = (name: string) => (attribute: JsxAttribute) =>
	attribute.kind !== "spread" && attribute.name === name;

export const attributeValue = (
	attributes: JsxAttribute[],
	name: string,
): string | undefined => {
	const found = attributes.find(named(name));
	return found && "value" in found ? found.value : undefined;
};

export type AttributeInput =
	| { kind: "string"; value: string }
	| { kind: "expression"; value: string }
	| { kind: "boolean" }
	| null;

export const withAttribute = (
	attributes: JsxAttribute[],
	name: string,
	input: AttributeInput,
): JsxAttribute[] => {
	const matches = named(name);
	if (input === null)
		return attributes.filter((attribute) => !matches(attribute));
	const next: JsxAttribute =
		input.kind === "boolean"
			? { kind: "boolean", name }
			: { kind: input.kind, name, value: input.value };
	const index = attributes.findIndex(matches);
	if (index < 0) return [...attributes, next];
	return attributes.map((attribute, at) => (at === index ? next : attribute));
};

export const hasAttribute = (attributes: JsxAttribute[], name: string) =>
	attributes.some(named(name));
