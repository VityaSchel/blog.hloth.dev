import { Fragment, Slice, type Node as PmNode } from "prosemirror-model";
import { schema } from "./schema";

const hasFootnotes = (doc: PmNode) =>
	doc.lastChild?.type === schema.nodes.footnotes;

export const trailingPosition = (doc: PmNode) =>
	hasFootnotes(doc)
		? doc.content.size - doc.lastChild!.nodeSize
		: doc.content.size;

export const isEmptyParagraph = (node: PmNode | null): node is PmNode =>
	node?.type === schema.nodes.paragraph && node.content.size === 0;

export const blankTailStart = (doc: PmNode) => {
	let end = trailingPosition(doc);
	let before = doc.resolve(end).nodeBefore;
	while (isEmptyParagraph(before)) {
		end -= before.nodeSize;
		before = doc.resolve(end).nodeBefore;
	}
	return end;
};

export const endsWithParagraph = (doc: PmNode) =>
	doc.maybeChild(doc.childCount - (hasFootnotes(doc) ? 2 : 1))?.type ===
	schema.nodes.paragraph;

export const withTrailingParagraph = (doc: PmNode): PmNode => {
	if (endsWithParagraph(doc)) return doc;
	const at = trailingPosition(doc);
	return doc.replace(
		at,
		at,
		new Slice(Fragment.from(schema.nodes.paragraph.create()), 0, 0),
	);
};
