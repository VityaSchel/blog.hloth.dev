import type { EditorView } from "prosemirror-view";

const SAMPLE = ":scope > :not(.full-bleed, .postkit-component)";

export const contentColumn = (view: EditorView) =>
	(view.dom.querySelector(SAMPLE) ?? view.dom).getBoundingClientRect();

export const clampToColumn = (view: EditorView, box: DOMRect): DOMRect => {
	const column = contentColumn(view);
	if (box.left >= column.left - 1 && box.right <= column.right + 1) return box;
	const left = Math.max(box.left, column.left);
	const right = Math.max(left, Math.min(box.right, column.right));
	return new DOMRect(left, box.top, right - left, box.height);
};
