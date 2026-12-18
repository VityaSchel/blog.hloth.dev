import { NodeSelection, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isComponentBlock } from "../mdx-doc/schema";
import { isInFootnotes } from "../footnotes";
import { caretAtEdge } from "../plugins/key-exits";
import {
	caretInCell,
	cellAt,
	editTable,
	insertRow,
	shape,
	type CellAt,
} from "./tables";
import { paragraphBeside } from "./blocks";

const leaveTable = (view: EditorView, at: CellAt, direction: -1 | 1) => {
	const { state } = view;
	const edge = direction < 0 ? at.table : at.table + at.node.nodeSize;
	const $edge = state.doc.resolve(edge);
	const neighbour = direction < 0 ? $edge.nodeBefore : $edge.nodeAfter;
	if (neighbour && isComponentBlock(neighbour))
		return state.tr.setSelection(
			NodeSelection.create(
				state.doc,
				direction < 0 ? edge - neighbour.nodeSize : edge,
			),
		);
	const found = Selection.findFrom($edge, direction);
	if (found && !isInFootnotes(state.doc, found.from))
		return state.tr.setSelection(found);
	return paragraphBeside(state.tr, edge);
};

const appendRow = (view: EditorView, at: CellAt, column: number) => {
	const { rows } = shape(at.node);
	const tr = editTable(view.state, at.table, insertRow(rows));
	return tr && caretInCell(tr, at.table, rows, column, false);
};

const previousCell = (view: EditorView, at: CellAt) => {
	if (at.row === 0 && at.column === 0) return null;
	const { columns } = shape(at.node);
	const row = at.column === 0 ? at.row - 1 : at.row;
	const column = at.column === 0 ? columns - 1 : at.column - 1;
	return caretInCell(view.state.tr, at.table, row, column);
};

const nextCell = (view: EditorView, at: CellAt) => {
	const { rows, columns } = shape(at.node);
	if (at.row === rows - 1 && at.column === columns - 1)
		return appendRow(view, at, 0);
	const row = at.column === columns - 1 ? at.row + 1 : at.row;
	const column = at.column === columns - 1 ? 0 : at.column + 1;
	return caretInCell(view.state.tr, at.table, row, column);
};

const vertical = (view: EditorView, at: CellAt, direction: -1 | 1) => {
	if (!view.endOfTextblock(direction < 0 ? "up" : "down")) return undefined;
	const { rows } = shape(at.node);
	const row = at.row + direction;
	if (row < 0 || row >= rows) return leaveTable(view, at, direction);
	return caretInCell(view.state.tr, at.table, row, at.column);
};

const commandFor = (
	view: EditorView,
	event: KeyboardEvent,
	at: CellAt,
): Transaction | null | undefined => {
	switch (event.key) {
		case "Tab":
			return event.shiftKey ? previousCell(view, at) : nextCell(view, at);
		case "Enter": {
			if (event.shiftKey) return undefined;
			const { rows } = shape(at.node);
			if (at.row === rows - 1) return appendRow(view, at, at.column);
			return caretInCell(view.state.tr, at.table, at.row + 1, at.column);
		}
		case "ArrowUp":
			return event.shiftKey ? undefined : vertical(view, at, -1);
		case "ArrowDown":
			return event.shiftKey ? undefined : vertical(view, at, 1);
		case "Backspace":
			return caretAtEdge(view.state.selection, -1) ? null : undefined;
		case "Delete":
			return caretAtEdge(view.state.selection, 1) ? null : undefined;
		default:
			return undefined;
	}
};

export const tableKeyDown = (view: EditorView, event: KeyboardEvent) => {
	if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey)
		return false;
	const at = cellAt(view.state);
	if (!at) return false;
	const tr = commandFor(view, event, at);
	if (tr === undefined) return false;
	event.preventDefault();
	if (tr) view.dispatch(tr.scrollIntoView());
	return true;
};
