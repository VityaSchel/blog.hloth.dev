import type { EditorView } from "prosemirror-view";
import { gutterFrameOf } from "./block-scope";
import { clampToColumn } from "./column";
import { GRIP_GAP } from "./gutter-layout";
import { HANDLE_SIZE } from "./line-center";
import { boxOf } from "./slot-box";

const INSET = 12;

export const SIDE_IMAGE = ".image-side[data-side]";

export const sideImageAt = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	return dom instanceof HTMLElement &&
		dom.parentElement === view.dom &&
		dom.matches(SIDE_IMAGE)
		? dom
		: null;
};

export const sideGrip = (view: EditorView, pos: number, box: DOMRect) =>
	sideImageAt(view, pos)
		? {
				box,
				edge: box.left + INSET + HANDLE_SIZE + GRIP_GAP,
				line: box.top + INSET + HANDLE_SIZE / 2,
			}
		: null;

export const gutterEdge = (view: EditorView, pos: number) => {
	const owner = boxOf(view, gutterFrameOf(view.state.doc.resolve(pos)));
	return owner && clampToColumn(view, owner).left;
};
