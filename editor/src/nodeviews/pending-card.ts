import type { Node as PmNode } from "prosemirror-model";
import { specForNode } from "../mdx-doc/schema";
import { attributeValue, jsxAttributes } from "../mdx-doc/attributes";

export const placeholderCard = (node: PmNode): HTMLElement => {
	const spec = specForNode(node.type.name);
	const attributes = jsxAttributes(node);
	const detail = spec?.props
		.filter((prop) => prop.kind === "string")
		.map((prop) => attributeValue(attributes, prop.name))
		.find(Boolean);
	const card = document.createElement("div");
	card.className = "postkit-placeholder";
	card.contentEditable = "false";
	const title = document.createElement("strong");
	title.textContent = spec?.label ?? String(node.attrs.name);
	card.append(title);
	if (detail) {
		const text = document.createElement("span");
		text.textContent = detail;
		card.append(text);
	}
	return card;
};
