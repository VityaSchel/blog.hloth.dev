import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Selection, Transaction } from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { ReplaceAroundStep, ReplaceStep } from "prosemirror-transform";
import { isHistoryTransaction } from "prosemirror-history";
import { GALLERY, isAlbum } from "../media/carousel";

const albumDepth = ($pos: ResolvedPos) => {
	for (let depth = $pos.depth; depth > 0; depth -= 1)
		if (isAlbum($pos.node(depth))) return depth;
	return null;
};

const inItemSlot = ($pos: ResolvedPos) => {
	const depth = albumDepth($pos);
	if (depth === null) return false;
	const hidesCaptions = $pos.node(depth).type.name === GALLERY;
	return hidesCaptions ? $pos.depth > depth : $pos.depth === depth + 1;
};

const strays = (selection: Selection) =>
	selection instanceof TextSelection
		? inItemSlot(selection.$from) || inItemSlot(selection.$to)
		: !(selection instanceof NodeSelection) &&
			selection.empty &&
			albumDepth(selection.$from) !== null;

const albumOf = (state: EditorState) => {
	const { $from } = state.selection;
	const depth = albumDepth($from);
	return depth === null
		? null
		: NodeSelection.create(state.doc, $from.before(depth));
};

const fillsEmptyItem = (doc: PmNode, from: number) => {
	const $from = doc.resolve(from);
	return inItemSlot($from) && $from.parent.childCount === 0;
};

const insertsIntoItem = (tr: Transaction) =>
	tr.steps.some(
		(step, index) =>
			(step instanceof ReplaceStep || step instanceof ReplaceAroundStep) &&
			step.slice.size > 0 &&
			fillsEmptyItem(tr.docs[index], step.from),
	);

const foreign = (tr: Transaction) =>
	isHistoryTransaction(tr) || tr.getMeta("addToHistory") === false;

export const carouselItemGuard = () =>
	new Plugin({
		filterTransaction: (tr) =>
			!tr.docChanged || foreign(tr) || !insertsIntoItem(tr),
		appendTransaction: (_trs, _old, state) => {
			if (!strays(state.selection)) return null;
			const album = albumOf(state);
			return album ? state.tr.setSelection(album) : null;
		},
	});
