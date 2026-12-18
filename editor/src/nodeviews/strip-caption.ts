import type { Node as PmNode } from "prosemirror-model";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { jsxAttributes } from "../mdx-doc/attributes";
import { literalValue } from "../host/literal";

const captionValue = (node: PmNode): unknown => {
	const caption = jsxAttributes(node).find(
		(attribute) => attribute.kind !== "spread" && attribute.name === "caption",
	);
	if (!caption || !("value" in caption)) return undefined;
	return caption.kind === "string"
		? caption.value
		: literalValue(caption.value);
};

export const isCaptionedStrip = (node: PmNode) => {
	if (node.attrs.name !== "Carousel") return false;
	const caption = captionValue(node);
	return typeof caption === "string" && caption.trim() !== "";
};

export const viewSpec = (node: PmNode, spec: ComponentSpec | undefined) =>
	spec && isCaptionedStrip(node)
		? { ...spec, rootTag: "figure", slotTag: "div" }
		: spec;

export const viewKey = (node: PmNode) =>
	`${node.attrs.name}:${isCaptionedStrip(node)}`;
