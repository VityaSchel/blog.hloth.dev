import { NodeSelection, type Command } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { itemPositions } from "./carousel";
import { isItemSelection, selectItems } from "./item-selection";
import { pickedItems } from "./item-pick";
import { removeItems } from "./item-removal";

const between = (a: number, b: number) =>
	Array.from({ length: Math.abs(b - a) + 1 }, (_, at) => Math.min(a, b) + at);

export const extendItems =
	(direction: -1 | 1): Command =>
	(state, dispatch) => {
		const picked = pickedItems(state);
		if (!picked) return false;
		const head = picked.head + direction;
		if (head < 0 || head >= picked.album.node.childCount) return true;
		const indices = between(picked.anchor, head);
		const next = selectItems(
			state.doc,
			picked.album.pos,
			indices,
			picked.anchor,
			head,
		);
		if (next) dispatch?.(state.tr.setSelection(next).scrollIntoView());
		return true;
	};

export const stepItems =
	(direction: -1 | 1): Command =>
	(state, dispatch) => {
		const { selection } = state;
		if (!isItemSelection(selection)) return false;
		const { indices, album } = selection;
		const edge = direction < 0 ? indices[0] : indices[indices.length - 1];
		const target = edge + direction;
		const index = target >= 0 && target < album.node.childCount ? target : edge;
		const at = itemPositions(album)[index];
		dispatch?.(
			state.tr
				.setSelection(NodeSelection.create(state.doc, at))
				.scrollIntoView(),
		);
		return true;
	};

export const leaveItems: Command = (state, dispatch) => {
	const { selection } = state;
	if (!isItemSelection(selection)) return false;
	const album = NodeSelection.create(state.doc, selection.album.pos);
	dispatch?.(state.tr.setSelection(album).scrollIntoView());
	return true;
};

export const removePicked: Command = (state, dispatch) => {
	const { selection } = state;
	if (!isItemSelection(selection)) return false;
	const tr = closeHistory(state.tr);
	removeItems(tr, selection.album, selection.indices);
	dispatch?.(tr.scrollIntoView());
	return true;
};

export const selectAllItems: Command = (state, dispatch) => {
	const picked = pickedItems(state);
	const count = picked?.album.node.childCount ?? 0;
	if (!picked || picked.indices.length >= count) return false;
	const all = Array.from({ length: count }, (_, index) => index);
	const next = selectItems(state.doc, picked.album.pos, all, 0, count - 1);
	if (next) dispatch?.(state.tr.setSelection(next));
	return true;
};

export const holdItems: Command = (state) => isItemSelection(state.selection);
