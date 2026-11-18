import type { TableHover, TableShape } from "./table-hover";

const BAR = 16;
export const GAP_ABOVE = 2;
const CELL_PADDING = 8;
export const MIN_HIT = 24;
export const COLUMN_BAR = BAR;
export const COLUMN_GAP = 4;
const REACH_BELOW = 8;
const CLEAR_OF_TABLE = 1;

export const rowExtendBar = (below: number, dragging: boolean) => {
	const height = Math.max(0, Math.min(BAR, below - 4)) || (dragging ? BAR : 0);
	if (!height)
		return {
			height,
			hit: "; --postkit-hit-up: -2px; --postkit-hit-down: -1px",
		};
	const down = Math.max(
		0,
		Math.min(REACH_BELOW, below - GAP_ABOVE - height, height),
	);
	const up = Math.min(
		GAP_ABOVE + CELL_PADDING,
		Math.max(CLEAR_OF_TABLE, MIN_HIT - height - down),
	);
	return {
		height,
		hit: `; --postkit-hit-up: ${up}px; --postkit-hit-down: ${down}px`,
	};
};

export const insideHit = (
	bar: { inside: boolean; hitOut: number; hitIn: number },
	hover: Pick<TableHover, "rect" | "rows" | "row">,
) => {
	if (!bar.inside) return "";
	const row = hover.rows[hover.row] ?? hover.rows[0];
	const plus = row ? (row.top + row.bottom) / 2 - hover.rect.top - 1 : 0;
	return `; --postkit-hit-out: ${bar.hitOut}px; --postkit-hit-in: ${bar.hitIn}px; --postkit-plus-y: ${plus}px`;
};

export const boxStyle = (
	left: number,
	top: number,
	width: number,
	height: number,
) => `left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px`;

const INSIDE_BAR = 16;
const INSIDE_MIN = 8;
const INSIDE_HIT = 25;
const BORDER = 1;

export const columnBar = (hover: TableShape) => {
	const last = hover.columns.at(-1)?.right ?? hover.rect.right;
	const right = Math.min(Math.ceil(last), hover.rect.right);
	const inside = right + COLUMN_GAP + COLUMN_BAR > hover.limit;
	const end = Math.min(last, hover.rect.right, hover.limit);
	const textEdge = Math.floor(hover.textRight) + 1;
	const width = inside
		? Math.min(INSIDE_BAR, Math.max(INSIDE_MIN, end - textEdge))
		: COLUMN_BAR;
	const left = inside ? end - width : right + COLUMN_GAP;
	const padded = width - 2 * BORDER;
	const room = Math.max(0, hover.edge - left - width + BORDER);
	const hitOut = inside ? Math.min(room, INSIDE_HIT - padded) : 0;
	const clear = Math.max(0, left + BORDER - textEdge);
	const hitIn = inside
		? Math.min(clear, Math.max(0, INSIDE_HIT - padded - hitOut))
		: 0;
	return { right, inside, left, width, hitOut, hitIn };
};
