import { EditorState, type Transaction } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { dropBlock } from "../chrome/drop-move";
import { planDrop, type Placement } from "../chrome/drop-rules";
import { albumEnd, isAlbum, itemPositions, type AlbumRef } from "./carousel";
import { deleteItems } from "./item-removal";
import { selectItems, type Picked } from "./item-selection";

export type { Picked };

const sorted = (indices: readonly number[]) =>
	[...new Set(indices)].sort((a, b) => a - b);

const itemsOf = ({ album, indices }: Picked) =>
	sorted(indices).map((index) => album.node.child(index));

const selectRun = (tr: Transaction, start: number, count: number) => {
	const $start = tr.doc.resolve(start);
	const first = $start.index();
	const indices = Array.from({ length: count }, (_, offset) => first + offset);
	const selection = selectItems(tr.doc, $start.before(), indices);
	return selection ? tr.setSelection(selection) : tr;
};

const insertionPoint = (album: AlbumRef, boundary: number) =>
	boundary >= album.node.childCount
		? albumEnd(album)
		: itemPositions(album)[boundary];

const reordered = (picked: Picked, boundary: number) => {
	const chosen = sorted(picked.indices);
	const rest = Array.from(
		{ length: picked.album.node.childCount },
		(_, index) => index,
	).filter((index) => !chosen.includes(index));
	const at = boundary - chosen.filter((index) => index < boundary).length;
	return [...rest.slice(0, at), ...chosen, ...rest.slice(at)];
};

export const moveItemsWithin = (
	state: EditorState,
	picked: Picked,
	boundary: number,
): Transaction | null => {
	const order = reordered(picked, boundary);
	if (order.every((index, at) => index === at)) return null;
	const { pos } = picked.album;
	const items = itemsOf(picked);
	const tr = closeHistory(state.tr);
	deleteItems(tr, pos, picked.indices);
	const remaining = tr.doc.nodeAt(pos)!;
	const at = order.indexOf(sorted(picked.indices)[0]);
	const start = insertionPoint({ pos, node: remaining }, at);
	tr.insert(start, Fragment.from(items));
	return selectRun(tr, start, items.length).scrollIntoView();
};

export const moveItemsInto = (
	state: EditorState,
	picked: Picked,
	target: AlbumRef,
	boundary: number,
): Transaction | null => {
	if (target.pos === picked.album.pos)
		return moveItemsWithin(state, picked, boundary);
	if (!isAlbum(state.doc.nodeAt(target.pos))) return null;
	const items = itemsOf(picked);
	const tr = closeHistory(state.tr);
	const start = insertionPoint(target, boundary);
	tr.insert(start, Fragment.from(items));
	const inserted = tr.steps.length;
	deleteItems(tr, tr.mapping.map(picked.album.pos, 1), picked.indices);
	const landed = tr.mapping.slice(inserted).map(start, 1);
	return selectRun(tr, landed, items.length).scrollIntoView();
};

export const splitOff = (state: EditorState, picked: Picked) => {
	const { pos, node } = picked.album;
	const items = itemsOf(picked);
	const album = node.type.createChecked(
		{ name: node.attrs.name },
		Fragment.from(items),
	);
	const tr = state.tr;
	const end = pos + node.nodeSize;
	tr.insert(end, album);
	deleteItems(tr, pos, picked.indices);
	return { tr, at: tr.mapping.slice(1).map(end, 1), count: items.length };
};

const gapOf = (doc: PmNode, placement: Placement) => {
	if (placement.kind === "child") return placement.item + 1;
	const start = placement.parent === null ? 0 : placement.parent + 1;
	return doc.resolve(start).posAtIndex(placement.index);
};

const mappedPlacement = (
	from: PmNode,
	to: PmNode,
	placement: Placement,
	map: (pos: number, assoc: number) => number,
): Placement => {
	if (placement.kind === "child")
		return { kind: "child", item: map(placement.item, 1) };
	const $gap = to.resolve(map(gapOf(from, placement), -1));
	return {
		kind: "sibling",
		parent: $gap.depth === 0 ? null : $gap.before(),
		index: $gap.index(),
	};
};

export const dropItemsBetween = (
	state: EditorState,
	picked: Picked,
	placement: Placement,
): Transaction | null => {
	const whole = sorted(picked.indices).length >= picked.album.node.childCount;
	const here = planDrop(state.doc, picked.album.pos, placement);
	if (!here || (whole && here.noop)) return null;
	const split = splitOff(state, picked);
	const middle = EditorState.create({ doc: split.tr.doc });
	const next = mappedPlacement(state.doc, middle.doc, placement, (pos, assoc) =>
		split.tr.mapping.map(pos, assoc),
	);
	const plan = planDrop(middle.doc, split.at, next);
	if (!plan) return null;
	const moved = plan.noop ? null : dropBlock(middle, split.at, next);
	if (!plan.noop && !moved) return null;
	const tr = closeHistory(state.tr);
	for (const step of [...split.tr.steps, ...(moved?.steps ?? [])])
		tr.step(step);
	const landed = moved ? moved.selection.from : split.at;
	if (!isAlbum(tr.doc.nodeAt(landed))) return tr.scrollIntoView();
	return selectRun(tr, landed + 1, split.count).scrollIntoView();
};
