import type { EditorView } from "prosemirror-view";
import { frameBox, relativeRect, unionRect, type Rect } from "./geometry";

const LINE_SLOP = 2;

const lastLine = (rects: DOMRect[]): Rect | null => {
	const last = rects.at(-1);
	if (!last) return null;
	return rects
		.filter((rect) => Math.abs(rect.top - last.top) < LINE_SLOP)
		.reduce<Rect>((box, rect) => unionRect(box, rect), last);
};

export const pasteAnchor = (
	view: EditorView,
	from: number,
	to: number,
): Rect | null => {
	const range = view.dom.ownerDocument.createRange();
	try {
		const start = view.domAtPos(from, 1);
		const end = view.domAtPos(to, -1);
		range.setStart(start.node, start.offset);
		range.setEnd(end.node, end.offset);
	} catch {
		return null;
	}
	const rects = Array.from(range.getClientRects()).filter(
		(rect) => rect.width > 0 && rect.height > 0,
	);
	const line = lastLine(rects);
	return line && relativeRect(line, frameBox(view));
};
