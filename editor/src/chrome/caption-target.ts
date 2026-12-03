import type { Node as PmNode } from "prosemirror-model";
import { hasBlankCaption } from "../mdx-doc/to-mdast";
import { GALLERY } from "../media/carousel";

export const captionable = (doc: PmNode, pos: number) => {
	const node = doc.nodeAt(pos);
	if (!node || !hasBlankCaption(node)) return false;
	return doc.resolve(pos).parent.type.name !== GALLERY;
};
