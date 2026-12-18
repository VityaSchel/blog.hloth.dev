import type { Node as PmNode } from "prosemirror-model";
import {
	deleteColumn,
	deleteRow,
	hasHeader,
	insertColumn,
	insertRow,
	rowsOf,
	type TableEdit,
} from "./tables";

export type ExtendAxis = "row" | "column";

export const EXTEND_STEP: Record<ExtendAxis, number> = { row: 32, column: 120 };

const MIN_COLUMN_STEP = 40;
const REACHABLE_COLUMNS = 3;

export const columnStep = (space: number) =>
	Math.min(
		EXTEND_STEP.column,
		Math.max(MIN_COLUMN_STEP, Math.floor(space / REACHABLE_COLUMNS)),
	);

const MIN_COLUMNS = 1;

const emptyRow = (row: PmNode) => {
	let empty = true;
	row.forEach((cell) => {
		if (cell.content.size) empty = false;
	});
	return empty;
};

const emptyColumn = (rows: PmNode[], column: number) =>
	rows.every((row) => !row.maybeChild(column)?.content.size);

export const removableTrailing = (node: PmNode, axis: ExtendAxis) => {
	const rows = rowsOf(node);
	let count = 0;
	if (axis === "row") {
		const least = hasHeader(node) ? 2 : 1;
		while (
			rows.length - count > least &&
			emptyRow(rows[rows.length - 1 - count])
		)
			count += 1;
		return count;
	}
	const width = rows[0]?.childCount ?? 0;
	while (width - count > MIN_COLUMNS && emptyColumn(rows, width - 1 - count))
		count += 1;
	return count;
};

export const extendSteps = (
	node: PmNode,
	axis: ExtendAxis,
	delta: number,
	step = EXTEND_STEP[axis],
) => {
	const steps = Math.trunc(delta / step);
	if (steps >= 0) return steps;
	const removable = Math.min(-steps, removableTrailing(node, axis));
	return removable ? -removable : 0;
};

const EDITS = {
	row: { grow: insertRow, shrink: deleteRow },
	column: { grow: insertColumn, shrink: deleteColumn },
} as const;

export const resizeTable =
	(axis: ExtendAxis, steps: number): TableEdit =>
	(grid) => {
		const edge = axis === "row" ? grid.rows.length : grid.align.length;
		const at = steps > 0 ? edge : edge + steps;
		const edit = EDITS[axis][steps > 0 ? "grow" : "shrink"](at);
		let focus: ReturnType<TableEdit> = null;
		for (let step = 0; step < Math.abs(steps); step += 1) focus = edit(grid);
		return focus;
	};
