import { COLUMN_BAR, COLUMN_GAP, MIN_HIT, columnBar } from "./table-bars";
import type { TableShape } from "./table-hover";

export const TABLE_SCROLL_GUTTER = 24;

const SPARE = 2;

type Bar = ReturnType<typeof columnBar>;

const insideHitWidth = (bar: Bar) =>
	Math.max(bar.left + bar.width, bar.left + bar.width - 1 + bar.hitOut) -
	Math.min(bar.left, bar.left + 1 - bar.hitIn);

type RoomPlan = { room: number; outside: number; text: boolean };

export const planRoom = (table: TableShape, scrolls: boolean): RoomPlan => {
	const outside = Math.max(
		TABLE_SCROLL_GUTTER,
		Math.ceil(table.rect.right - table.limit + COLUMN_GAP + COLUMN_BAR),
	);
	const plan = (room: number, text = false) => ({ room, outside, text });
	if (scrolls) return plan(TABLE_SCROLL_GUTTER);
	const bar = columnBar(table);
	const last = table.columns.at(-1);
	if (!bar.inside || !last) return plan(0);
	const reach = Math.min(bar.left, bar.left + 1 - bar.hitIn);
	if (reach - last.left < MIN_HIT) return plan(outside);
	if (insideHitWidth(bar) >= MIN_HIT) return plan(0);
	const space = table.edge - Math.floor(table.textRight) - 1;
	const slack = Math.max(0, table.rect.right - last.right);
	return plan(
		Math.min(outside, Math.ceil(slack + MIN_HIT + SPARE - space)),
		true,
	);
};

export const settledRoom = (
	{ room, outside, text }: RoomPlan,
	applied: number,
	scrolls: boolean,
) =>
	text && (applied >= outside || (applied > 0 && scrolls)) ? outside : room;
