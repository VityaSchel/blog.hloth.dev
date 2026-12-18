import type { Attrs, Node as PmNode } from "prosemirror-model";
import { jsxAttributes, type JsxAttribute } from "./attributes";
import { textOf } from "./text-attribute";
import { isInlineImage } from "./schema";

const BREAKS = /\s*[\n\r\u2028\u2029]+\s*/g;

export const settingsAttributes = (owner: { attrs: Attrs }): JsxAttribute[] =>
	isInlineImage(owner as PmNode)
		? [
				{ kind: "string", name: "src", value: String(owner.attrs.url) },
				{ kind: "string", name: "alt", value: String(owner.attrs.alt) },
			]
		: jsxAttributes(owner);

export const inlineImageAttrs = (
	node: PmNode,
	attributes: JsxAttribute[],
): Attrs => {
	const alt = attributes.find(
		(attribute) => "name" in attribute && attribute.name === "alt",
	);
	return {
		...node.attrs,
		alt: (textOf(alt) ?? "").replace(BREAKS, " "),
	};
};
