import type { EditorView } from "prosemirror-view";
import { tableScroller } from "./table-scroll";

export const revealCaretCell = (view: EditorView) => {
	const { node } = view.domAtPos(view.state.selection.head);
	const element = node instanceof Element ? node : node.parentElement;
	const cell = element?.closest("td, th");
	const table = cell?.closest("table");
	if (!cell || !table || !view.dom.contains(table)) return;
	const scroller = tableScroller(table);
	const box = cell.getBoundingClientRect();
	const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
	const right = left + scroller.clientWidth;
	if (box.left < left) scroller.scrollLeft -= Math.ceil(left - box.left);
	else if (box.right > right)
		scroller.scrollLeft += Math.ceil(
			Math.min(box.right - right, box.left - left),
		);
};
