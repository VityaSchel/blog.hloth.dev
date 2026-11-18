import type { EditorView } from "prosemirror-view";
import type { Rect } from "./geometry";
import { gutterLeft, type HoverAnchor } from "./hover";
import { HANDLE_SIZE } from "./line-center";
import type { InsertOrigin } from "./insert-plan";

export const gripRect = (view: EditorView, anchor: HoverAnchor): Rect => {
	const left = gutterLeft(view, HANDLE_SIZE, anchor);
	const top = Math.min(anchor.rect.top, anchor.line - HANDLE_SIZE / 2);
	const bottom = Math.max(anchor.rect.bottom, anchor.line + HANDLE_SIZE / 2);
	return { left, top, right: left + HANDLE_SIZE, bottom };
};

export const slashOrigin = (view: EditorView, slash: number): InsertOrigin => {
	const $slash = view.state.doc.resolve(slash);
	const head = view.state.selection.head;
	return {
		pos: $slash.before(),
		slash: { from: slash, to: Math.max(slash + 1, head) },
	};
};
