import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../hash";
import { isComponentBlock } from "../schema";
import { childrenOf } from "../to-mdast";

const TIGHT_ALBUMS = new Set(["Carousel", "Gallery"]);

export const isAlbumTag = (name: string) => TIGHT_ALBUMS.has(name);

export const isAlbumName = (node: PmNode) => isAlbumTag(node.attrs.name);

const IMAGE_FORMS = new Set(["image", "panorama", "carousel", "gallery"]);

export const isImageForm = (node: PmNode) => IMAGE_FORMS.has(node.type.name);

const VIDEO_FORMS = new Set(["video", "carousel", "gallery"]);

export const isVideoForm = (node: PmNode) => VIDEO_FORMS.has(node.type.name);

const sameContent = (a: PmNode, b: PmNode) =>
	a.childCount === b.childCount &&
	a.children.every(
		(child, index) => nodeHash(child) === nodeHash(b.child(index)),
	);

export const isSwitchedAlbum = (node: PmNode, original: PmNode) =>
	node.type !== original.type &&
	isAlbumName(node) &&
	isAlbumName(original) &&
	sameContent(node, original);

const SIBLING_GAP = /\n\n(?= {2}<[A-Z])/g;

export const isTightAlbum = (node: PmNode) =>
	isAlbumName(node) &&
	childrenOf(node).every((child) => isComponentBlock(child));

export const tightenAlbum = (node: PmNode, text: string) =>
	isTightAlbum(node) ? text.replace(SIBLING_GAP, "\n") : text;
