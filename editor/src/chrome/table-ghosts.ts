import type { Rect } from "./geometry";
import type { TableHover } from "./table-hover";
import {
	EXTEND_STEP,
	removableTrailing,
	type ExtendAxis,
} from "./table-extend";
import type { Span } from "./table-preview";

export const lastRowHeight = (hover: TableHover) => {
	const last = hover.rows.at(-1);
	return last ? last.bottom - last.top : EXTEND_STEP.row;
};

export const trailingColumnFloor = (hover: TableHover) => {
	const removable = removableTrailing(hover.node, "column");
	const kept = hover.columns.at(-1 - removable);
	const last = hover.columns.at(-1);
	return removable && kept && last ? kept.right - last.right : 0;
};

export const snappedRowOffset = (
	hover: TableHover,
	steps: number,
	rowHeight: number,
) => {
	if (steps >= 0) return steps * rowHeight;
	const kept = hover.rows.at(-1 + steps);
	const last = hover.rows.at(-1);
	return kept && last ? kept.bottom - last.bottom : 0;
};

export const ghostCells = (
	hover: TableHover,
	axis: ExtendAxis,
	count: number,
	rowHeight: number,
	spans: () => Span[] | null,
): Rect[] => {
	const { rect, rows, columns } = hover;
	if (!count) return [];
	if (count < 0) return (axis === "row" ? rows : columns).slice(count);
	const cells: Rect[] = [];
	if (axis === "row")
		for (let step = 0; step < count; step += 1) {
			const top = rect.bottom + step * rowHeight;
			for (const column of columns)
				cells.push({ ...column, top, bottom: top + rowHeight });
		}
	else
		for (const span of spans() ?? [])
			for (const row of rows)
				cells.push({
					...row,
					left: rect.left + span.left,
					right: rect.left + span.right,
				});
	return cells;
};
