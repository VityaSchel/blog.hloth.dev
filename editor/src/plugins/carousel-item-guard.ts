import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Selection, Transaction } from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { ReplaceAroundStep, ReplaceStep } from "prosemirror-transform";
import { isHistoryTransaction } from "prosemirror-history";
import { CAROUSEL } from "../media/carousel";

const carouselDepth = ($pos: ResolvedPos) => {
	for (let depth = $pos.depth; depth > 0; depth -= 1)
		if ($pos.node(depth).type.name === CAROUSEL) return depth;
	return null;
};

const inItemSlot = ($pos: ResolvedPos) => {
	const depth = carouselDepth($pos);
	return depth !== null && $pos.depth === depth + 1;
};

const strays = (selection: Selection) =>
	selection instanceof TextSelection
		? inItemSlot(selection.$from) || inItemSlot(selection.$to)
		: !(selection instanceof NodeSelection) &&
			selection.empty &&
			carouselDepth(selection.$from) !== null;

const carouselOf = (state: EditorState) => {
	const { $from } = state.selection;
	const depth = carouselDepth($from);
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
			const carousel = carouselOf(state);
			return carousel ? state.tr.setSelection(carousel) : null;
		},
	});
