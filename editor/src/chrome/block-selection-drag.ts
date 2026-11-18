import { EditorState, type Transaction } from "prosemirror-state";
import { prepareTransfer } from "../plugins/drag-transfer";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "../plugins/block-selection";
import {
	blocksIn,
	rangeBetween,
	type BlockRange,
} from "../plugins/block-selection-range";
import { dropBlock } from "./drop-move";
import { dropPlacements, planDrop, type Placement } from "./drop-rules";
import { schema } from "../mdx-doc/schema";

export const draggedGroup = (view: EditorView, pos: number) => {
	const { selection } = view.state;
	if (!isBlockSelection(selection) || selection.blocks.length < 2) return null;
	return pos >= selection.from && pos < selection.to ? selection.range : null;
};

const hostOf = (placement: Placement) =>
	placement.kind === "sibling" ? placement.parent : placement.item;

const insideGroup = (doc: PmNode, group: BlockRange, placement: Placement) => {
	const host = hostOf(placement);
	if (host !== null && host >= group.from && host < group.to) return true;
	if (placement.kind !== "sibling") return false;
	const $from = doc.resolve(group.from);
	const parent = $from.depth === 0 ? null : $from.before();
	const first = $from.index();
	const last = doc.resolve(group.to).index();
	return (
		placement.parent === parent &&
		placement.index >= first &&
		placement.index <= last
	);
};

export const groupPlacements = (
	doc: PmNode,
	group: BlockRange,
	placements: Placement[],
) => {
	const blocks = blocksIn(doc, group);
	return placements.filter(
		(placement) =>
			!insideGroup(doc, group, placement) &&
			blocks.every(({ pos }) => planDrop(doc, pos, placement) !== null),
	);
};

export const groupTransfer = (
	view: EditorView,
	group: BlockRange,
	transfer: DataTransfer,
) => {
	const slice = view.state.doc.slice(group.from, group.to);
	const { dom, text } = view.serializeForClipboard(slice);
	transfer.clearData();
	transfer.setData("text/html", dom.innerHTML);
	transfer.setData("text/plain", text);
	transfer.effectAllowed = "move";
	const image = view.nodeDOM(group.from);
	if (image instanceof HTMLElement) transfer.setDragImage(image, 0, 0);
	view.dragging = { slice, move: true };
};

const gapOf = (doc: PmNode, placement: Placement) => {
	if (placement.kind === "child") return placement.item + 1;
	const start = placement.parent === null ? 0 : placement.parent + 1;
	return doc.resolve(start).posAtIndex(placement.index);
};

const landedBlock = (doc: PmNode, node: PmNode, near: number) => {
	let best: number | null = null;
	doc.descendants((child, pos) => {
		if (
			child === node &&
			(best === null || Math.abs(pos - near) < Math.abs(best - near))
		)
			best = pos;
		return !child.isTextblock;
	});
	if (best === null) return null;
	const $pos = doc.resolve(best);
	const wrapped =
		$pos.parent.type === schema.nodes.listItem &&
		$pos.index() === 0 &&
		node.type !== schema.nodes.listItem;
	return wrapped ? $pos.before() : best;
};

const gapBefore = (doc: PmNode, pos: number): Placement => {
	const $pos = doc.resolve(pos);
	const parent = $pos.depth === 0 ? null : $pos.before();
	return { kind: "sibling", parent, index: $pos.index() };
};

export const dropGroup = (
	state: EditorState,
	group: BlockRange,
	placement: Placement,
): Transaction | null => {
	const tr = state.tr;
	let target = placement;
	let current = state;
	const landed: number[] = [];
	for (const { pos, node } of blocksIn(state.doc, group).reverse()) {
		const step = dropBlock(current, tr.mapping.map(pos, 1), target);
		if (!step) return null;
		const near = step.mapping.map(gapOf(current.doc, target));
		for (const each of step.steps) tr.step(each);
		landed.forEach((at, index) => (landed[index] = step.mapping.map(at, 1)));
		current = EditorState.create({ doc: tr.doc });
		const at = landedBlock(tr.doc, node, near);
		if (at === null) return null;
		landed.unshift(at);
		target = gapBefore(tr.doc, at);
	}
	const last = landed[landed.length - 1];
	const end = last + (tr.doc.nodeAt(last)?.nodeSize ?? 0);
	const range = rangeBetween(tr.doc, landed[0], end);
	if (range) tr.setSelection(BlockSelection.create(tr.doc, range));
	return tr.scrollIntoView();
};

export type DragPlan = {
	source: number;
	placements: Placement[];
	move: (state: EditorState, placement: Placement) => Transaction | null;
};

export const planDrag = (
	view: EditorView,
	pos: number,
	node: PmNode,
	transfer: DataTransfer,
): DragPlan | null => {
	const group = draggedGroup(view, pos);
	const source = group?.from ?? pos;
	const all = dropPlacements(view.state.doc, source);
	const placements = group ? groupPlacements(view.state.doc, group, all) : all;
	if (!placements.length) return null;
	if (group) groupTransfer(view, group, transfer);
	else prepareTransfer(view, pos, node, transfer);
	const move: DragPlan["move"] = (state, placement) =>
		group
			? dropGroup(state, group, placement)
			: dropBlock(state, source, placement);
	return { source, placements, move };
};
