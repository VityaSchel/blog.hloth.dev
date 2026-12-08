import type { Node as PmNode } from "prosemirror-model";
import { hasBlankCaption } from "../mdx-doc/to-mdast";
import { GALLERY } from "../media/carousel";

export const inGallery = (doc: PmNode, pos: number) =>
	doc.resolve(pos).parent.type.name === GALLERY;

export const captionable = (doc: PmNode, pos: number) => {
	const node = doc.nodeAt(pos);
	return Boolean(node && hasBlankCaption(node));
};

export const captionsInPlace = (doc: PmNode, pos: number) =>
	captionable(doc, pos) && !inGallery(doc, pos);
