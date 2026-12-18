import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Selection, Transaction } from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { ReplaceAroundStep, ReplaceStep } from "prosemirror-transform";
import { isHistoryTransaction } from "prosemirror-history";
import { CAROUSEL, GALLERY, isAlbum } from "../media/carousel";
import { BlockSelection } from "./block-selection";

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

const itemAround = ($pos: ResolvedPos) => {
	const depth = albumDepth($pos);
	return depth === null || $pos.depth === depth ? null : $pos.before(depth + 1);
};

const strays = (selection: Selection) =>
	selection instanceof TextSelection
		? inItemSlot(selection.$from) || inItemSlot(selection.$to)
		: !(selection instanceof NodeSelection) &&
			selection.empty &&
			albumDepth(selection.$from) !== null;

const albumOf = (doc: PmNode, $pos: ResolvedPos) => {
	const depth = albumDepth($pos);
	return depth === null ? null : NodeSelection.create(doc, $pos.before(depth));
};

const wholeBlocks = (doc: PmNode, { $from, $to, anchor, head }: Selection) => {
	const album = albumOf(doc, $from);
	return album?.node.type.name === GALLERY && $to.pos < album.to
		? album
		: BlockSelection.between(doc, anchor, head);
};

const guarded = ({ doc, selection }: EditorState): Selection | null => {
	const { $from, $to } = selection;
	if (
		selection instanceof TextSelection &&
		itemAround($from) !== itemAround($to)
	)
		return wholeBlocks(doc, selection);
	return strays(selection) ? albumOf(doc, $from) : null;
};

const fillsEmptyItem = (doc: PmNode, from: number) => {
	const $from = doc.resolve(from);
	return inItemSlot($from) && $from.parent.childCount === 0;
};

const ITEM_CAPTION = "postkit:item-caption";

export const opensItemCaption = (tr: Transaction) =>
	tr.setMeta(ITEM_CAPTION, true);

const isBlankParagraph = (node: PmNode | null) =>
	node?.type.name === "paragraph" && node.content.size === 0;

const insertsCaption = (doc: PmNode, step: ReplaceStep | ReplaceAroundStep) => {
	const { content, openStart, openEnd } = step.slice;
	if (!(step instanceof ReplaceStep) || step.from !== step.to) return false;
	if (openStart || openEnd || content.childCount !== 1) return false;
	const $at = doc.resolve(step.from);
	const album = albumDepth($at);
	return (
		isBlankParagraph(content.firstChild) &&
		album === $at.depth - 1 &&
		$at.node(album).type.name === CAROUSEL &&
		$at.parent.childCount === 0
	);
};

const setsCaption = (doc: PmNode, step: ReplaceStep | ReplaceAroundStep) => {
	const { content, openStart, openEnd } = step.slice;
	if (!(step instanceof ReplaceStep) || openStart || openEnd) return false;
	const $at = doc.resolve(step.from);
	const album = albumDepth($at);
	const line = content.firstChild;
	return (
		album === $at.depth - 1 &&
		$at.node(album).type.name === GALLERY &&
		step.from === $at.start() &&
		step.to === $at.end() &&
		content.childCount === 1 &&
		line?.type.name === "paragraph" &&
		line.content.size > 0
	);
};

const captionField = (tr: Transaction) => {
	const root = tr.getMeta("appendedTransaction") as Transaction | undefined;
	const marked = tr.getMeta(ITEM_CAPTION) || root?.getMeta(ITEM_CAPTION);
	return Boolean(marked) && tr.steps.length === 1;
};

const itemAt = (doc: PmNode, pos: number) => itemAround(doc.resolve(pos));

const movesOut = (doc: PmNode, { from, to, gapFrom }: ReplaceAroundStep) => {
	const item = itemAt(doc, gapFrom);
	if (item === null || item === itemAt(doc, from)) return false;
	return from !== item || to !== item + doc.nodeAt(item)!.nodeSize;
};

const harmful = (doc: PmNode, step: ReplaceStep | ReplaceAroundStep) =>
	(step.slice.size > 0 && fillsEmptyItem(doc, step.from)) ||
	itemAt(doc, step.from) !== itemAt(doc, step.to) ||
	(step instanceof ReplaceAroundStep && movesOut(doc, step));

const harmsItem = (tr: Transaction) =>
	tr.steps.some(
		(step, index) =>
			(step instanceof ReplaceStep || step instanceof ReplaceAroundStep) &&
			harmful(tr.docs[index], step) &&
			!(tr.getMeta(ITEM_CAPTION) && insertsCaption(tr.docs[index], step)) &&
			!(captionField(tr) && setsCaption(tr.docs[index], step)),
	);

const foreign = (tr: Transaction) =>
	isHistoryTransaction(tr) || tr.getMeta("addToHistory") === false;

export const carouselItemGuard = () =>
	new Plugin({
		filterTransaction: (tr) => !tr.docChanged || foreign(tr) || !harmsItem(tr),
		appendTransaction: (_trs, _old, state) => {
			const selection = guarded(state);
			return selection ? state.tr.setSelection(selection) : null;
		},
	});
