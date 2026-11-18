import type { EditorState, PluginView } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isBlockSelection } from "./block-selection";
import { trackPointer } from "./block-selection-pointer";
import { blockSelectionOverlay } from "../chrome/block-selection-overlay";
import { loadMdx } from "./block-selection-clipboard";

type Listener = (state: EditorState) => void;

const listeners = new WeakMap<EditorView, Set<Listener>>();

export const watchBlockSelection = (view: EditorView, listener: Listener) => {
	const set = listeners.get(view) ?? new Set<Listener>();
	listeners.set(view, set);
	set.add(listener);
	listener(view.state);
	return () => {
		set.delete(listener);
	};
};

export const blockSelectionAttributes = (
	state: EditorState,
): Record<string, string> =>
	isBlockSelection(state.selection) ? { class: "postkit-block-selecting" } : {};

export const blockSelectionView = (view: EditorView): PluginView => {
	const overlay = blockSelectionOverlay(view);
	void loadMdx();
	const release = trackPointer(view, overlay.marquee);
	return {
		update: (next, previous) => {
			const { selection, doc } = next.state;
			if (selection.eq(previous.selection) && doc === previous.doc) return;
			if (isBlockSelection(selection) || isBlockSelection(previous.selection))
				overlay.schedule();
			for (const listener of listeners.get(next) ?? []) listener(next.state);
		},
		destroy: () => {
			release();
			overlay.destroy();
		},
	};
};
