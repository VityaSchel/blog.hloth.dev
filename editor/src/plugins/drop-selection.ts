import type { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

let dropped: Selection | null = null;

export const rememberDrop = (view: EditorView) => {
	dropped = view.state.selection;
};

export const selectedByDrop = (view: EditorView) =>
	dropped !== null && view.state.selection === dropped;
