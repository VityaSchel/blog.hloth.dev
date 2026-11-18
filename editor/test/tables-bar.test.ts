import { describe, expect, test } from "bun:test";
import { columnBar } from "../src/chrome/table-bars";
import type { TableHover } from "../src/chrome/table-hover";
import { schema } from "../src/mdx-doc/schema";

const hover = (
	tableRight: number,
	lastColumn: number,
	limit: number,
	textRight = -Infinity,
) =>
	({
		pos: 0,
		node: schema.nodes.paragraph.create(),
		rect: { left: 64, top: 0, right: tableRight, bottom: 100 },
		clip: { left: 64, right: tableRight },
		rows: [],
		columns: [{ left: 64, top: 0, right: lastColumn, bottom: 100 }],
		row: 0,
		column: 0,
		below: 20,
		limit,
		edge: limit + 5,
		textRight,
	}) satisfies TableHover;

describe("column bar", () => {
	test("sits right after the last column, not the table box", () => {
		expect(columnBar(hover(696, 330, 715))).toEqual({
			right: 330,
			inside: false,
			left: 334,
			width: 16,
			hitOut: 0,
			hitIn: 0,
		});
	});

	test("moves into the last column's right padding when the window has no room", () => {
		expect(columnBar(hover(696, 900, 715))).toEqual({
			right: 696,
			inside: true,
			left: 680,
			width: 16,
			hitOut: 11,
			hitIn: 0,
		});
	});

	test("keeps a 25 px hit inside the window by reaching into the strip's column", () => {
		const bar = columnBar(hover(712, 900, 715));
		expect(bar).toMatchObject({ left: 696, width: 16, hitOut: 9, hitIn: 2 });
		expect(bar.left + bar.width - 1 + bar.hitOut).toBeLessThanOrEqual(720);
	});

	const hitWidth = (bar: ReturnType<typeof columnBar>) =>
		Math.max(bar.left + bar.width, bar.left + bar.width - 1 + bar.hitOut) -
		Math.min(bar.left, bar.left + 1 - bar.hitIn);

	test("ends at the last cell's right border and hits 24 px or more from the padding box", () => {
		for (let right = 695.25; right <= 712; right += 0.25) {
			const bar = columnBar(hover(right, 900, 715));
			expect(bar.inside).toBe(true);
			expect(bar.left + bar.width).toBe(right);
			expect(hitWidth(bar)).toBeGreaterThanOrEqual(24);
			expect(bar.left + bar.width - 1 + bar.hitOut).toBeLessThanOrEqual(720);
		}
	});

	test("narrows to stay clear of the last column's text and hits 24 px wherever the window allows", () => {
		for (let right = 695.25; right <= 712; right += 0.25) {
			const text = right - 12.5;
			const textEdge = Math.floor(text) + 1;
			const bar = columnBar(hover(right, 900, 715, text));
			expect(bar.left).toBeGreaterThanOrEqual(textEdge);
			expect(bar.left + bar.width).toBe(right);
			expect(Math.floor(bar.left + 1 - bar.hitIn)).toBeGreaterThanOrEqual(
				textEdge,
			);
			expect(hitWidth(bar)).toBeGreaterThanOrEqual(
				Math.min(24, Math.floor(720 - textEdge)),
			);
		}
		const roomy = columnBar(hover(712, 900, 715, 694.5));
		expect(roomy.width).toBe(16);
		expect(roomy.left + 1 - roomy.hitIn).toBeGreaterThan(694.5);
	});

	test("rounds a collapsed half border up to the table edge", () => {
		expect(columnBar(hover(980, 979.5, 1275)).right).toBe(980);
	});

	test("stays outside when exactly enough room", () => {
		expect(columnBar(hover(980, 980, 1000)).inside).toBe(false);
	});
});
