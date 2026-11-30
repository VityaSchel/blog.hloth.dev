import type { Node as PmNode } from "prosemirror-model";
import { isComponentBlock } from "../schema";
import { childrenOf } from "../to-mdast";

const TIGHT_ALBUMS = new Set(["Carousel", "Gallery"]);

export const isAlbumName = (node: PmNode) => TIGHT_ALBUMS.has(node.attrs.name);

const SIBLING_GAP = /\n\n(?= {2}<[A-Z])/g;

export const isTightAlbum = (node: PmNode) =>
	isAlbumName(node) &&
	childrenOf(node).every((child) => isComponentBlock(child));

export const tightenAlbum = (node: PmNode, text: string) =>
	isTightAlbum(node) ? text.replace(SIBLING_GAP, "\n") : text;
