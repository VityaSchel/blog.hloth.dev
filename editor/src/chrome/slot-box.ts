import type { EditorView } from "prosemirror-view";
import { slotOf } from "../plugins/component-lock";
import { within } from "./geometry";
import { isSlotted } from "./block-scope";

export const boxOf = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	if (!(dom instanceof Element)) return null;
	const emptyNote = dom.matches("li[data-footnote] > [data-postkit-tight]");
	return (emptyNote ? dom.parentElement! : dom).getBoundingClientRect();
};

export const outsideSlot = (view: EditorView, pos: number, y: number) => {
	const root = view.nodeDOM(pos);
	const slot = root instanceof Element ? slotOf(root) : null;
	const box = slot?.getBoundingClientRect();
	return box !== undefined && (y < box.top || y > box.bottom);
};

export const slottedAround = (
	view: EditorView,
	pos: number,
	x: number,
	y: number,
) => {
	const $pos = view.state.doc.resolve(pos);
	for (let depth = $pos.depth; depth > 0; depth -= 1) {
		const at = $pos.before(depth);
		const box = boxOf(view, at);
		if (isSlotted($pos.node(depth)) && box && within(box, x, y)) return at;
	}
	return null;
};
