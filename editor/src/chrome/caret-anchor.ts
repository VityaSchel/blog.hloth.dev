import type { EditorView } from "prosemirror-view";
import { topBlock } from "./blocks";
import { draggableHost } from "./hover-targets";
import { measure, type HoverAnchor } from "./hover";

export const anchorAtCaret = (view: EditorView): HoverAnchor | null => {
	const block = topBlock(view.state);
	return block
		? (measure(view, draggableHost(view.state.doc, block.pos))?.anchor ?? null)
		: null;
};

export const remeasure = (view: EditorView, anchor: HoverAnchor) => {
	if (view.state.doc.nodeAt(anchor.pos) !== anchor.node) return anchor;
	const measured = measure(view, anchor.pos);
	return measured ? { ...measured.anchor, edge: anchor.edge } : anchor;
};

export const anchorAt = (view: EditorView, pos: number): HoverAnchor | null =>
	pos >= 0 && pos < view.state.doc.content.size
		? (measure(view, pos)?.anchor ?? null)
		: null;

const REVEAL_GAP = 8;

const revealDelta = (top: number, height: number, viewport: number) => {
	if (top < REVEAL_GAP) return top - REVEAL_GAP;
	const fits = height + 2 * REVEAL_GAP <= viewport;
	const bottom = top + height + REVEAL_GAP - viewport;
	if (fits && bottom > 0) return bottom;
	return !fits && top >= viewport - REVEAL_GAP ? top - REVEAL_GAP : 0;
};

export const revealBlock = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	const win = dom?.ownerDocument?.defaultView;
	if (!(dom instanceof Element) || !win) return;
	const { top, height } = dom.getBoundingClientRect();
	const delta = revealDelta(top, height, win.innerHeight);
	if (delta) win.scrollBy({ top: delta, behavior: "instant" });
};
