import { describe, expect, test } from "bun:test";
import type { TableShape } from "../src/chrome/table-hover";
import {
	planRoom,
	settledRoom,
	TABLE_SCROLL_GUTTER,
} from "../src/chrome/table-room";
import { schema } from "../src/mdx-doc/schema";

const table = (
	right: number,
	columns: [number, number][],
	limit: number,
	textRight: number,
): TableShape => ({
	pos: 0,
	node: schema.nodes.paragraph.create(),
	rect: { left: 40, top: 0, right, bottom: 100 },
	clip: { left: 40, right },
	rows: [],
	columns: columns.map(([left, end]) => ({
		left,
		top: 0,
		right: end,
		bottom: 100,
	})),
	below: 20,
	limit,
	edge: limit + 5,
	textRight,
});

describe("table room", () => {
	test("leaves a table alone when the + bar fits outside", () => {
		expect(planRoom(table(400, [[300, 400]], 715, 380), false).room).toBe(0);
	});

	test("keeps the scroll gutter for a table that scrolls sideways", () => {
		expect(planRoom(table(712, [[600, 900]], 715, 700), true).room).toBe(
			TABLE_SCROLL_GUTTER,
		);
	});

	test("moves the bar outside when it would cover a narrow last column", () => {
		const columns: [number, number][] = [
			[600, 686],
			[686, 712],
		];
		const plan = planRoom(table(712, columns, 715, 670), false);
		expect(plan).toEqual({ room: 24, outside: 24, text: false });
	});

	test("narrows the table just enough for a 24 px hit beside cramped text", () => {
		const plan = planRoom(table(703.5, [[600, 701.69]], 707, 690), false);
		expect(plan).toEqual({ room: 7, outside: 24, text: true });
	});

	test("keeps the inside bar when its hit already reaches 24 px", () => {
		expect(planRoom(table(712, [[600, 712]], 715, 680), false).room).toBe(0);
	});

	test("falls back to the outside room when narrowing makes the table scroll", () => {
		const plan = { room: 7, outside: 24, text: true };
		expect(settledRoom(plan, 0, false)).toBe(7);
		expect(settledRoom(plan, 7, false)).toBe(7);
		expect(settledRoom(plan, 7, true)).toBe(24);
		expect(settledRoom(plan, 24, false)).toBe(24);
		expect(settledRoom({ ...plan, text: false }, 7, true)).toBe(7);
	});
});
