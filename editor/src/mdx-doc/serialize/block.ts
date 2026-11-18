import type { Node as PmNode } from "prosemirror-model";
import { stringifyMdx } from "../processor";
import { blockFrom } from "../to-mdast";
import { isComponentBlock } from "../schema";
import { tabIndentJsx } from "./indent";
import { DEFAULT_MARKERS, type Markers } from "./markers";
import { tightenAlbum } from "./albums";

export const serializeBlock = (
	node: PmNode,
	markers: Markers = DEFAULT_MARKERS,
): string => {
	if (node.type.name === "unknownBlock") return node.attrs.value;
	const text = stringifyMdx(
		{ type: "root", children: [blockFrom(node)] },
		markers,
	).replace(/\n+$/, "");
	return isComponentBlock(node) ? tabIndentJsx(tightenAlbum(node, text)) : text;
};
