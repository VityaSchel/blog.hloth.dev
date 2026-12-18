import type { Node as PmNode } from "prosemirror-model";

const WRAPPED_BY_CAPTION = new Set(["Embed"]);

export const rendersSlot = (node: PmNode) =>
	node.childCount > 0 || !WRAPPED_BY_CAPTION.has(String(node.attrs.name));
