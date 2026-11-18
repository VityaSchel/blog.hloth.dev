import type { EditorState, Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../mdx-doc/attributes";
import { CAROUSEL, isBlankItem } from "./carousel";
import { schema } from "../mdx-doc/schema";
import {
	assetAttributes,
	assetNode,
	placeCarousel,
	placeUpload,
} from "./place";
import type { Insert } from "./batch-outcome";
import type { UploadSuccess } from "./protocol";

type Result = Pick<UploadSuccess, "files" | "identifiers">;

export type Placed = { tr: Transaction; end: number };

export const isBlankImage = (node: PmNode | null | undefined) =>
	node?.attrs.name === "Image" && isBlankItem(node);

const blankBefore = (state: EditorState, at: number) => {
	const node = state.doc.resolve(at).nodeBefore;
	return isBlankImage(node) ? { pos: at - node!.nodeSize, node: node! } : null;
};

const fill = (state: EditorState, at: number, result: Result): Placed => {
	const blank = blankBefore(state, at);
	if (!blank || assetNode(result).attrs.name !== "Image") {
		const tr = placeUpload(state, at, result, null);
		return { tr, end: tr.mapping.map(at) };
	}
	const attributes = assetAttributes(result, jsxAttributes(blank.node));
	const tr = state.tr.setNodeMarkup(blank.pos, undefined, {
		...blank.node.attrs,
		attributes,
	});
	return { tr, end: tr.mapping.map(at) };
};

const replace = (state: EditorState, at: number, results: Result[]): Placed => {
	const blank = blankBefore(state, at);
	if (!blank) return placeCarousel(state, at, results);
	const carousel = schema.nodes[CAROUSEL].createChecked(
		{ name: "Carousel" },
		results.map(assetNode),
	);
	const tr = state.tr.replaceWith(blank.pos, at, carousel);
	return { tr, end: blank.pos + carousel.nodeSize };
};

export const placeOnBlank = (
	state: EditorState,
	at: number,
	insert: Insert,
	results: Result[],
): Placed | null => {
	if (insert.placement === "replace") return replace(state, at, results);
	if (insert.placement === "fill") return fill(state, at, results[0]);
	return null;
};
