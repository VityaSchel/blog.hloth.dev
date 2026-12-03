import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { commitAttributes, targetAttributes } from "../../chrome/mark-anchor";
import {
	albumAround,
	itemPositions,
	moveItemOut,
	type AlbumRef,
} from "../../media/carousel";
import { addCaption } from "../../chrome/blocks";
import { withAttribute } from "../../mdx-doc/attributes";
import { namedAttribute } from "../inspector/inspector-values";
import { textSession } from "../inspector/fields/text-session";
import { chromeKey } from "../../plugins/chrome-key";
import {
	flushDrafts,
	type HistoryHost,
} from "../inspector/fields/field-draft.svelte";
import { requestFocus } from "./carousel-focus";
import { followItem, itemAnchor, removeAt, selectItem } from "./carousel-list";

const releaseFields = (root: HTMLElement | null | undefined) => {
	flushDrafts();
	const active = root?.ownerDocument.activeElement;
	if (active instanceof HTMLElement && root?.contains(active)) active.blur();
};

export type ItemPlace = {
	carousel: AlbumRef | null;
	index: number;
	root?: HTMLElement;
};

export const itemActions = (
	view: EditorView,
	place: () => ItemPlace,
	leave: () => void = () => undefined,
) => ({
	go(delta: number) {
		const { carousel, index } = place();
		const next = index + delta;
		if (!carousel || next < 0 || next >= carousel.node.childCount) return false;
		flushDrafts();
		leave();
		const tr = selectItem(view.state, carousel, next);
		if (tr) view.dispatch(tr.scrollIntoView());
		return true;
	},
	toCarousel() {
		const { carousel, index } = place();
		if (!carousel) return;
		flushDrafts();
		leave();
		requestFocus({ kind: "row", index });
		const { state } = view;
		view.dispatch(
			state.tr
				.setSelection(NodeSelection.create(state.doc, carousel.pos))
				.setMeta(chromeKey, "reveal"),
		);
	},
	moveOut() {
		releaseFields(place().root);
		leave();
		const { carousel, index } = place();
		if (!carousel) return;
		const tr = moveItemOut(view.state, carousel, index);
		if (tr) view.dispatch(tr.scrollIntoView());
	},
	caption(close: () => void) {
		releaseFields(place().root);
		leave();
		const { carousel, index } = place();
		if (!carousel) return;
		close();
		view.focus();
		addCaption(itemPositions(carousel)[index])(view.state, view.dispatch);
	},
	remove() {
		releaseFields(place().root);
		leave();
		const { carousel, index } = place();
		if (!carousel) return;
		view.dispatch(removeAt(view.state, carousel, index));
		view.focus();
	},
});

export const itemAlt = (view: EditorView, pos: number, index: number) => {
	const at = albumAround(view.state.doc, pos);
	let anchor = at && itemAnchor(at, index);
	const follow = () => {
		const around = albumAround(view.state.doc, pos);
		anchor = anchor && followItem(around, index, anchor);
		return anchor !== null;
	};
	const current = () => namedAttribute(targetAttributes(view, { pos }), "alt");
	const session = textSession(current, () => true);
	const commit = (value: string, host: HistoryHost = view) => {
		if (!follow()) return false;
		const attributes = targetAttributes(view, { pos });
		commitAttributes(
			host as EditorView,
			{ pos },
			withAttribute(attributes, "alt", session.input(value)),
		);
		return true;
	};
	return { follow, commit, open: session.open, close: session.close };
};
