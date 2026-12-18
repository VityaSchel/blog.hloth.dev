import type { EditorView } from "prosemirror-view";
import { px } from "./geometry";
import { inHiddenCopy } from "./hidden-copy";
import { tableScroller } from "./table-scroll";

export type Span = { left: number; right: number };

export const tableElement = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	return dom instanceof Element ? dom.querySelector("table") : null;
};

const widen = (count: number) => (copy: HTMLElement) => {
	const table = copy as HTMLTableElement;
	for (const row of Array.from(table.rows)) {
		const last = row.cells[row.cells.length - 1];
		if (!last) continue;
		for (let added = 0; added < count; added += 1)
			row.append(last.cloneNode(false));
	}
};

const addedSpans = (count: number) => (copy: HTMLElement) => {
	const origin = copy.getBoundingClientRect().left;
	const cells = Array.from((copy as HTMLTableElement).rows[0]?.cells ?? []);
	return cells.slice(-count).map((cell) => {
		const box = cell.getBoundingClientRect();
		return { left: box.left - origin, right: box.right - origin };
	});
};

export const addedColumnSpans = (
	view: EditorView,
	table: HTMLTableElement,
	count: number,
): Span[] | null =>
	count > 0 ? inHiddenCopy(view, table, widen(count), addedSpans(count)) : null;

export const reserveBelow = (table: HTMLTableElement, space: number) => {
	if (space <= 0) return () => undefined;
	const scroller = tableScroller(table);
	const base = px(getComputedStyle(scroller).marginBottom);
	scroller.style.setProperty("margin-bottom", `${base + space}px`, "important");
	return () => scroller.style.removeProperty("margin-bottom");
};
