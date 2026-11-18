import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { schema } from "../mdx-doc/schema";
import { frameBox, relativeRect, type Rect } from "./geometry";
import { tableElement } from "./table-preview";
import { tableScroller } from "./table-scroll";

export type TableShape = {
	pos: number;
	node: PmNode;
	rect: Rect;
	clip: { left: number; right: number };
	rows: Rect[];
	columns: Rect[];
	below: number;
	limit: number;
	edge: number;
	textRight: number;
};

export type TableHover = TableShape & { row: number; column: number };

const REACH = 28;
const HIT_REACH = 5;

const spaceBelow = (element: Element) => {
	const next = element.nextElementSibling;
	if (!next) return Infinity;
	return (
		next.getBoundingClientRect().top - element.getBoundingClientRect().bottom
	);
};

const visibleTextRight = (table: HTMLTableElement) => {
	const clip = tableScroller(table).getBoundingClientRect();
	const range = document.createRange();
	let right = -Infinity;
	for (const cell of Array.from(table.querySelectorAll("td, th"))) {
		range.selectNodeContents(cell);
		for (const rect of Array.from(range.getClientRects()))
			if (rect.width > 0 && rect.left < clip.right)
				right = Math.max(right, Math.min(rect.right, clip.right));
	}
	return right;
};

export type TableDom = { pos: number; node: PmNode; table: HTMLTableElement };

export const tablesIn = (view: EditorView) => {
	const found: TableDom[] = [];
	view.state.doc.descendants((node, pos) => {
		if (node.type !== schema.nodes.table) return !node.isTextblock;
		const table = tableElement(view, pos);
		if (table) found.push({ pos, node, table });
		return false;
	});
	return found;
};

const near = (box: DOMRect, x: number, y: number) =>
	x >= box.left - REACH &&
	x <= box.right + REACH &&
	y >= box.top - REACH &&
	y <= box.bottom + REACH;

const indexAt = (boxes: Rect[], value: number, axis: "x" | "y") => {
	const index = boxes.findIndex((box) =>
		axis === "x" ? value < box.right : value < box.bottom,
	);
	return index < 0 ? boxes.length - 1 : index;
};

export const measureTable = (
	view: EditorView,
	element: HTMLTableElement,
	pos: number,
	node: PmNode,
): TableShape => {
	const frame = frameBox(view);
	const scroller = tableScroller(element);
	const rect = relativeRect(scroller.getBoundingClientRect(), frame);
	const rows = Array.from(element.rows).map((row) =>
		relativeRect(row.getBoundingClientRect(), frame),
	);
	const columns = Array.from(element.rows[0]?.cells ?? []).map((cell) => {
		const box = relativeRect(cell.getBoundingClientRect(), frame);
		return { ...box, top: rect.top, bottom: rect.bottom };
	});
	const left = rect.left + scroller.clientLeft;
	return {
		pos,
		node,
		rect,
		clip: { left, right: left + scroller.clientWidth },
		rows,
		columns,
		below: spaceBelow(scroller),
		limit: document.documentElement.clientWidth - frame.left - HIT_REACH,
		edge: document.documentElement.clientWidth - frame.left,
		textRight: visibleTextRight(element) - frame.left,
	};
};

export const tableAt = (
	view: EditorView,
	point: { x: number; y: number },
): TableHover | null => {
	const found = tablesIn(view).find(({ table }) =>
		near(tableScroller(table).getBoundingClientRect(), point.x, point.y),
	);
	if (!found) return null;
	const shape = measureTable(view, found.table, found.pos, found.node);
	const frame = frameBox(view);
	return {
		...shape,
		row: indexAt(shape.rows, point.y - frame.top, "y"),
		column: indexAt(shape.columns, point.x - frame.left, "x"),
	};
};
