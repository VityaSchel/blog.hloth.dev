import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames, syncSelection, waitForSaved } from "./editor";
import { cellCounts } from "./table-disk";
import { caretCell, editorTable, savedTable } from "./table-edit";
import { shape, shootTable } from "./table-narrow-fixtures";
import {
	ADD_COLUMN_SELECTOR,
	chromeOverText,
	CHROME_BESIDE_INSIDE_BAR,
	measureHovered,
	MIN_HIT,
	textUnder,
} from "./table-narrow-probe";
import { exactHit } from "./table-narrow-style";

export const visibleCell = (table: Locator, row: number, column: number) =>
	table.evaluate(
		(element, [r, c]) => {
			const grid = element as HTMLTableElement;
			const scroller = grid.closest(".table-scroll")!;
			const left = scroller.getBoundingClientRect().left + scroller.clientLeft;
			const right = left + scroller.clientWidth;
			const box = grid.rows[r].cells[c].getBoundingClientRect();
			const from = Math.max(box.left, left);
			const to = Math.min(box.right, right);
			return {
				x: (from + to) / 2,
				y: (box.top + box.bottom) / 2,
				from,
				to,
				left,
				right,
				whole: box.left >= left - 1 && box.right <= right + 1,
			};
		},
		[row, column] as const,
	);

export const hoverVisible = async (
	page: Page,
	table: Locator,
	row: number,
	column: number,
) => {
	const at = await visibleCell(table, row, column);
	await page.mouse.move(at.x, at.y, { steps: 3 });
	await settleFrames(page);
	return at;
};

export const cellUnderPointer = (page: Page, x: number, y: number) =>
	page.evaluate(
		([px, py]) => {
			const cell = document
				.elementsFromPoint(px, py)
				.find((element) => element.matches("td, th"));
			if (!(cell instanceof HTMLTableCellElement)) return null;
			const row = cell.parentElement as HTMLTableRowElement;
			return { row: row.rowIndex, column: cell.cellIndex };
		},
		[x, y] as const,
	);

export const expectGripsOn = async (
	page: Page,
	table: Locator,
	row: number,
	column: number,
	label: string,
) => {
	const at = await visibleCell(table, row, column);
	const m = await measureHovered(page);
	const rowCenter = (m.rowGrip.top + m.rowGrip.bottom) / 2;
	const columnCenter = (m.columnGrip.left + m.columnGrip.right) / 2;
	expect(Math.abs(rowCenter - at.y), `${label} row grip`).toBeLessThanOrEqual(
		1,
	);
	if (at.whole)
		expect(
			Math.abs(columnCenter - at.x),
			`${label} column grip`,
		).toBeLessThanOrEqual(1);
	expect(
		m.columnGrip.right,
		`${label} column grip on its column`,
	).toBeGreaterThan(at.from);
	expect(m.columnGrip.left, `${label} column grip on its column`).toBeLessThan(
		at.to,
	);
	expect(m.columnGrip.left, `${label} grip in view`).toBeGreaterThanOrEqual(
		at.left - 0.5,
	);
	expect(m.columnGrip.right, `${label} grip in view`).toBeLessThanOrEqual(
		at.right + 0.5,
	);
	const chrome = m.inside ? CHROME_BESIDE_INSIDE_BAR : undefined;
	expect(
		await chromeOverText(page, table, row, column, chrome),
		`${label} chrome over text`,
	).toBe(0);
	return m;
};

export const expectBarReach = async (
	page: Page,
	table: Locator,
	label: string,
) => {
	const { rows, columns } = await shape(table);
	await hoverVisible(page, table, rows - 1, columns - 1);
	const m = await expectGripsOn(page, table, rows - 1, columns - 1, label);
	const hit = await exactHit(page, ADD_COLUMN_SELECTOR);
	console.log(
		`[table-session] ${label} ${JSON.stringify({ inside: m.inside, hit })}`,
	);
	expect(hit.width, `${label} add column hit`).toBeGreaterThanOrEqual(MIN_HIT);
	expect(hit.to, label).toBeLessThanOrEqual(m.viewport);
	if (!m.inside) return m;
	expect(await textUnder(table, m.addColumn), label).toBe(0);
	const last = await visibleCell(table, 0, columns - 1);
	expect(
		hit.from - last.from,
		`${label} last column reachable`,
	).toBeGreaterThanOrEqual(MIN_HIT);
	return m;
};

export const slideAlongInsideBar = async (
	page: Page,
	table: Locator,
	row: number,
) => {
	const bar = await measureHovered(page);
	const x = (bar.addColumn.left + bar.addColumn.right) / 2;
	const from = await visibleCell(table, (await shape(table)).rows - 1, 0);
	const to = await visibleCell(table, row, 0);
	await page.mouse.move(x, from.y, { steps: 2 });
	await page.mouse.move(x, to.y, { steps: 4 });
	await settleFrames(page);
	const columns = (await shape(table)).columns;
	await expectGripsOn(page, table, row, columns - 1, "along inside bar");
};

export const addHeadedColumn = async (page: Page, table: Locator) => {
	const { rows, columns } = await shape(table);
	await hoverVisible(page, table, rows - 1, columns - 1);
	await page.getByRole("button", { name: "Add column" }).click();
	await expect.poll(() => caretCell(page)).toEqual({ row: 0, column: columns });
	await page.keyboard.type(`Heading ${columns + 1}`);
	await settleFrames(page);
};

export const clickIntoCell = async (
	page: Page,
	table: Locator,
	row: number,
	column: number,
) => {
	const at = await visibleCell(table, row, column);
	await page.mouse.click(at.x, at.y);
	await syncSelection(page);
	return caretCell(page);
};

export const expectDiskShape = async (page: Page) => {
	await waitForSaved(page);
	const { columns } = await shape(editorTable(page));
	expect(cellCounts(await savedTable(page))[0]).toBe(columns);
};

export const shootSession = (page: Page, table: Locator, name: string) =>
	shootTable(page, table, name, 800);
