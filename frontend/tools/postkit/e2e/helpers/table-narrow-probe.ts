import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { revealSettled } from "./layout-settle";
import { cellAt } from "./table-edit";

export type Box = { left: number; top: number; right: number; bottom: number };

export const MIN_HIT = 24;
const CHROME = ".postkit-chrome > *, [data-postkit-handle]";
export const ROW_GRIP = ".postkit-table-grip[data-axis=row]";
export const COLUMN_GRIP = ".postkit-table-grip[data-axis=column]";
export const ADD_ROW_SELECTOR = ".postkit-table-extend[data-axis=row]";
export const ADD_COLUMN_SELECTOR = ".postkit-table-extend[data-axis=column]";

export const hoverCell = async (
	page: Page,
	table: Locator,
	row: number,
	column: number,
) => {
	await revealSettled(page, table);
	const cell = cellAt(table, row, column);
	const box = (await cell.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
		steps: 3,
	});
	await page.mouse.move(box.x + 8, box.y + box.height / 2, { steps: 2 });
	await settleFrames(page);
};

const boxOf = (page: Page, css: string) =>
	page.evaluate((selector) => {
		const box = document.querySelector(selector)?.getBoundingClientRect();
		return box
			? { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
			: null;
	}, css);

const span = (from: number, to: number) =>
	Array.from({ length: Math.round(to - from) + 1 }, (_, index) => from + index);

const owners = (page: Page, points: [number, number][], css: string) =>
	page.evaluate(
		([selector, list]) =>
			list.filter(([x, y]) =>
				document.elementFromPoint(x, y)?.closest(selector),
			),
		[css, points] as const,
	);

export const hitSpan = async (
	page: Page,
	css: string,
	axis: "x" | "y",
	box: Box,
) => {
	const x = (box.left + box.right) / 2;
	const y = (box.top + box.bottom) / 2;
	const line: [number, number][] =
		axis === "x"
			? span(box.left - 20, box.right + 20).map((at) => [at, y])
			: span(box.top - 20, box.bottom + 20).map((at) => [x, at]);
	const hits = await owners(page, line, css);
	const values = hits.map(([hx, hy]) => (axis === "x" ? hx : hy));
	return {
		size: hits.length,
		from: Math.min(...values),
		to: Math.max(...values),
	};
};

const textPoints = (
	table: Locator,
	row: number | null,
	column: number | null,
) =>
	table.evaluate(
		(element, [r, c]) => {
			const points: [number, number][] = [];
			const scroller = element.closest(".table-scroll")!;
			const clip = scroller.getBoundingClientRect();
			const clear =
				parseFloat(
					getComputedStyle(scroller).getPropertyValue("--postkit-scroll-clear"),
				) || 0;
			const rows = Array.from((element as HTMLTableElement).rows);
			rows.forEach((tr, rowIndex) =>
				Array.from(tr.cells).forEach((cell, columnIndex) => {
					if (r !== null && c !== null && rowIndex !== r && columnIndex !== c)
						return;
					const range = document.createRange();
					range.selectNodeContents(cell);
					for (const rect of Array.from(range.getClientRects())) {
						if (rect.width < 1) continue;
						const y = (rect.top + rect.bottom) / 2;
						const from = Math.ceil(Math.max(rect.left, clip.left + clear));
						const to = Math.min(rect.right, clip.right - 0.5);
						for (let x = from; x <= to; x += 1) points.push([x, y]);
					}
				}),
			);
			return points;
		},
		[row, column] as const,
	);

export const chromeOverText = async (
	page: Page,
	table: Locator,
	row: number | null = null,
	column: number | null = null,
	chrome = CHROME,
) => (await owners(page, await textPoints(table, row, column), chrome)).length;

export const CHROME_BESIDE_INSIDE_BAR = `.postkit-chrome > :not(${ADD_COLUMN_SELECTOR}[data-inside]), [data-postkit-handle]`;

export const textUnder = async (table: Locator, box: Box) =>
	(await textPoints(table, null, null)).filter(
		([x, y]) =>
			x >= box.left && x < box.right && y >= box.top && y < box.bottom,
	).length;

export const measureHovered = async (page: Page) => ({
	viewport: await page.evaluate(() => document.documentElement.clientWidth),
	handle: await boxOf(page, "[data-postkit-handle]"),
	rowGrip: (await boxOf(page, ROW_GRIP))!,
	columnGrip: (await boxOf(page, COLUMN_GRIP))!,
	addRow: (await boxOf(page, ADD_ROW_SELECTOR))!,
	addColumn: (await boxOf(page, ADD_COLUMN_SELECTOR))!,
	inside: await page.evaluate(
		(css) => document.querySelector(css)?.hasAttribute("data-inside") ?? false,
		ADD_COLUMN_SELECTOR,
	),
});

export const expectGripHits = async (page: Page, label: string) => {
	const m = await measureHovered(page);
	for (const [css, box] of [
		[ROW_GRIP, m.rowGrip],
		[COLUMN_GRIP, m.columnGrip],
	] as const)
		for (const axis of ["x", "y"] as const)
			expect(
				(await hitSpan(page, css, axis, box)).size,
				`${label} ${css} ${axis}`,
			).toBeGreaterThanOrEqual(MIN_HIT);
	return m;
};

export const expectHandleClearOfRowGrip = async (page: Page) => {
	const m = await measureHovered(page);
	if (!m.handle) return;
	const y = (m.rowGrip.top + m.rowGrip.bottom) / 2;
	const line = span(0, m.rowGrip.right + 4).map(
		(x) => [x, y] as [number, number],
	);
	const handle = await owners(page, line, "[data-postkit-handle]");
	const grip = await owners(page, line, ROW_GRIP);
	expect(grip.length, "row grip hit").toBeGreaterThanOrEqual(MIN_HIT);
	const lastHandle = Math.max(-1, ...handle.map(([x]) => x));
	expect(lastHandle, "handle ends before the row grip hit").toBeLessThan(
		Math.min(...grip.map(([x]) => x)),
	);
	expect(
		m.handle.right,
		"the grip box ends before the row grip box",
	).toBeLessThanOrEqual(m.rowGrip.left);
};

export const HANDLE_SELECTOR = '[aria-label="Block actions"]';
