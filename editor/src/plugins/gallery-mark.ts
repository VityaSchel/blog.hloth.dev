import { Plugin } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import { GALLERY } from "../media/carousel";

const galleryNodes = (doc: PmNode) => {
	const marks: Decoration[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name === GALLERY)
			marks.push(Decoration.node(pos, pos + node.nodeSize, {}));
		return !node.isTextblock && node.type.name !== GALLERY;
	});
	return DecorationSet.create(doc, marks);
};

export const galleryMark = () =>
	new Plugin<DecorationSet>({
		state: {
			init: (_config, { doc }) => galleryNodes(doc),
			apply: (tr, set) => (tr.docChanged ? galleryNodes(tr.doc) : set),
		},
		props: {
			decorations(state) {
				return this.getState(state);
			},
		},
	});
