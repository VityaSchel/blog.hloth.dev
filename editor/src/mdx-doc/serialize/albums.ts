import type { Node as PmNode } from "prosemirror-model";
import { isComponentBlock } from "../schema";
import { childrenOf } from "../to-mdast";

const TIGHT_ALBUMS = new Set(["Carousel", "Gallery"]);
const SIBLING_GAP = /\n\n(?= {2}<[A-Z])/g;

export const isTightAlbum = (node: PmNode) =>
	TIGHT_ALBUMS.has(node.attrs.name) &&
	childrenOf(node).every((child) => isComponentBlock(child));

export const tightenAlbum = (node: PmNode, text: string) =>
	isTightAlbum(node) ? text.replace(SIBLING_GAP, "\n") : text;
