import { Fragment, type Node as PmNode } from "prosemirror-model";
import {
	TextSelection,
	type Command,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { schema } from "../mdx-doc/schema";
import {
	buildTable,
	columnCount,
	hasHeader,
	rowsOf,
	type Align,
} from "../mdx-doc/table";
import { cellPos } from "./table-model";

export { hasHeader, rowsOf, type Align } from "../mdx-doc/table";
export { cellAt, shape, type CellAt } from "./table-model";

const { table } = schema.nodes;

type Grid = { rows: Fragment[][]; align: Align[]; header: boolean };

const gridOf = (node: PmNode): Grid => {
	const rows = rowsOf(node).map((row) => {
		const cells: Fragment[] = [];
		row.forEach((cell) => cells.push(cell.content));
		return cells;
	});
	const header = hasHeader(node);
	const width = header ? (rows[0]?.length ?? 0) : columnCount(node);
	const align = Array.from(
		{ length: width },
		(_, index) => (node.attrs.align as Align[])[index] ?? null,
	);
	return { rows, align, header };
};

const emptyCells = (count: number) =>
	Array.from({ length: count }, () => Fragment.empty);

export const caretInCell = (
	tr: Transaction,
	tablePos: number,
	row: number,
	column: number,
	end = true,
) => {
	const node = tr.doc.nodeAt(tablePos);
	if (!node) return tr;
	const rows = rowsOf(node);
	const r = Math.max(0, Math.min(row, rows.length - 1));
	const c = Math.max(0, Math.min(column, rows[r].childCount - 1));
	const pos = cellPos(node, tablePos, r, c);
	const cell = rows[r].child(c);
	const at = end ? pos + 1 + cell.content.size : pos + 1;
	return tr.setSelection(TextSelection.create(tr.doc, at));
};

export type TableEdit = (grid: Grid) => { row: number; column: number } | null;

export const editTable = (
	state: EditorState,
	tablePos: number,
	edit: TableEdit,
): Transaction | null => {
	const node = state.doc.nodeAt(tablePos);
	if (!node || node.type !== table) return null;
	const grid = gridOf(node);
	const focus = edit(grid);
	if (!focus) return null;
	const next = buildTable(node.attrs, grid.align, grid.rows, grid.header);
	const tr = state.tr.replaceWith(tablePos, tablePos + node.nodeSize, next);
	return caretInCell(tr, tablePos, focus.row, focus.column, false);
};

export const setHeaderRow =
	(on: boolean): TableEdit =>
	(grid) => {
		if (grid.header === on || !grid.rows.length) return null;
		grid.header = on;
		return { row: 0, column: 0 };
	};

export const toggleHeaderRow =
	(tablePos: number): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(tablePos);
		if (!node || node.type !== table) return false;
		const grid = gridOf(node);
		if (!setHeaderRow(!grid.header)(grid)) return false;
		const next = buildTable(node.attrs, grid.align, grid.rows, grid.header);
		const tr = state.tr.replaceWith(tablePos, tablePos + node.nodeSize, next);
		dispatch?.(closeHistory(tr));
		return true;
	};

export const canEdit = (node: PmNode, edit: TableEdit) =>
	edit(gridOf(node)) !== null;

const width = (grid: Grid) => grid.align.length;

const firstMovable = (grid: Grid) => (grid.header ? 1 : 0);

export const insertRow =
	(at: number): TableEdit =>
	(grid) => {
		if (at < firstMovable(grid)) return null;
		grid.rows.splice(at, 0, emptyCells(width(grid)));
		return { row: at, column: 0 };
	};

export const insertColumn =
	(at: number): TableEdit =>
	(grid) => {
		for (const cells of grid.rows) cells.splice(at, 0, Fragment.empty);
		grid.align.splice(at, 0, null);
		return { row: 0, column: at };
	};

const swap = <T>(list: T[], from: number, to: number) => {
	const [item] = list.splice(from, 1);
	list.splice(to, 0, item);
};

export const moveRow =
	(from: number, to: number): TableEdit =>
	(grid) => {
		const first = firstMovable(grid);
		if (from < first || to < first || to >= grid.rows.length || from === to)
			return null;
		swap(grid.rows, from, to);
		return { row: to, column: 0 };
	};

export const moveColumn =
	(from: number, to: number): TableEdit =>
	(grid) => {
		if (to < 0 || to >= width(grid) || from === to) return null;
		for (const cells of grid.rows) swap(cells, from, to);
		swap(grid.align, from, to);
		return { row: 0, column: to };
	};

export const deleteRow =
	(at: number): TableEdit =>
	(grid) => {
		const first = firstMovable(grid);
		if (at < first || grid.rows.length <= first + 1) return null;
		grid.rows.splice(at, 1);
		return { row: Math.min(at, grid.rows.length - 1), column: 0 };
	};

export const deleteColumn =
	(at: number): TableEdit =>
	(grid) => {
		if (width(grid) <= 1) return null;
		for (const cells of grid.rows) cells.splice(at, 1);
		grid.align.splice(at, 1);
		return { row: 0, column: Math.min(at, width(grid) - 1) };
	};

export const alignColumn =
	(at: number, align: Align): TableEdit =>
	(grid) => {
		grid.align[at] = align;
		return { row: 0, column: at };
	};

export const createTable = (rows: number, columns: number) =>
	buildTable(
		{},
		Array.from({ length: columns }, () => null),
		Array.from({ length: rows }, () => emptyCells(columns)),
	);
