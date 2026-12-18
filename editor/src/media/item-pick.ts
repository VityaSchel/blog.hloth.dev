import { NodeSelection, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { platform } from "../commands/platform";
import { claimPress } from "../nodeviews/claim-press";
import { isAlbum, selectedItem, type AlbumRef } from "./carousel";
import { isItemSelection, selectItems, type Picked } from "./item-selection";

export type Picking = Picked & { anchor: number; head: number };

export const pickedItems = (state: EditorState): Picking | null => {
	const { selection } = state;
	if (isItemSelection(selection))
		return {
			album: selection.album,
			indices: [...selection.indices],
			anchor: selection.anchorIndex,
			head: selection.headIndex,
		};
	const item = selectedItem(state);
	if (!item) return null;
	const { carousel: album, index } = item;
	return { album, indices: [index], anchor: index, head: index };
};

export const pickedFor = (
	state: EditorState,
	album: AlbumRef,
	index: number,
): Picked => {
	const current = pickedItems(state);
	return current?.album.pos === album.pos && current.indices.includes(index)
		? { album, indices: current.indices }
		: { album, indices: [index] };
};

const between = (a: number, b: number) =>
	Array.from({ length: Math.abs(b - a) + 1 }, (_, at) => Math.min(a, b) + at);

const toggles = (event: MouseEvent) =>
	platform === "mac" ? event.metaKey : event.ctrlKey;

let collapse: { view: EditorView; pos: number } | null = null;

export const takeCollapse = (view: EditorView) => {
	const next = collapse?.view === view ? collapse.pos : null;
	collapse = null;
	return next;
};

const albumOf = (state: EditorState, pos: number) => {
	const $pos = state.doc.resolve(pos);
	if ($pos.depth === 0 || !isAlbum($pos.parent)) return null;
	return {
		album: { pos: $pos.before(), node: $pos.parent },
		index: $pos.index(),
	};
};

export const nextPick = (
	state: EditorState,
	pos: number,
	how: { shift: boolean; toggle: boolean },
) => {
	const at = albumOf(state, pos);
	const current = pickedItems(state);
	if (!at || (!how.shift && !how.toggle)) return null;
	const { album, index } = at;
	const same = current?.album.pos === album.pos;
	if (how.shift) {
		if (!same) return null;
		const indices = between(current.anchor, index);
		return selectItems(state.doc, album.pos, indices, current.anchor, index);
	}
	if (!same) return NodeSelection.create(state.doc, pos);
	const has = current.indices.includes(index);
	const indices = has
		? current.indices.filter((each) => each !== index)
		: [...current.indices, index];
	if (!indices.length) return NodeSelection.create(state.doc, album.pos);
	const anchor = has && current.anchor === index ? indices[0] : current.anchor;
	return selectItems(state.doc, album.pos, indices, anchor, has ? null : index);
};

export const pickOnPointer = (
	view: EditorView,
	event: Event,
	pos: number | undefined,
) => {
	if (!(event instanceof MouseEvent) || event.button !== 0) return false;
	const at = pos === undefined ? null : albumOf(view.state, pos);
	if (pos === undefined || !at) return false;
	const how = { shift: event.shiftKey, toggle: toggles(event) };
	const next = nextPick(view.state, pos, how);
	if (next) {
		claimPress(event);
		view.focus();
		view.dispatch(view.state.tr.setSelection(next));
		return true;
	}
	const current = pickedItems(view.state);
	if (how.shift || how.toggle || !current || current.indices.length < 2)
		return false;
	if (current.album.pos !== at.album.pos) return false;
	if (!current.indices.includes(at.index)) return false;
	claimPress(event);
	view.focus();
	collapse = { view, pos };
	return true;
};
