import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForSaved } from "./editor";
import {
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "./real-post";
import { editorTable } from "./table-edit";
import { clickBar } from "./table-narrow-drag";
import {
	ADD_COLUMN_SELECTOR,
	chromeOverText,
	hitSpan,
	hoverCell,
	measureHovered,
	MIN_HIT,
} from "./table-narrow-probe";
import {
	authorTable,
	scrolling,
	shape,
	shootTable,
} from "./table-narrow-fixtures";
import { THEMES } from "./visual-shots";

const NARROW = [700, 720];

const scrollTable = (page: Page) =>
	page.locator(".postkit-content table", { hasText: "Long heading 1" }).first();

const settled = async (page: Page, table: Locator, expected: object) => {
	await waitForSaved(page);
	await expect.poll(() => shape(table)).toEqual(expected);
};

const menuAction = async (
	page: Page,
	table: Locator,
	at: [number, number],
	menu: "Row actions" | "Column actions",
	action: string,
) => {
	await hoverCell(page, table, ...at);
	await page.getByRole("button", { name: menu }).click();
	await page
		.getByRole("menu", { name: menu })
		.getByRole("menuitem", { name: action })
		.click();
};

const addAndRemove = async (page: Page, table: Locator) => {
	const base = await shape(table);
	await clickBar(page, table, "Add row");
	await settled(page, table, { ...base, rows: base.rows + 1 });
	await menuAction(page, table, [base.rows, 0], "Row actions", "Delete row");
	await settled(page, table, base);
	await clickBar(page, table, "Add column");
	await settled(page, table, { ...base, columns: base.columns + 1 });
	await menuAction(
		page,
		table,
		[0, base.columns],
		"Column actions",
		"Delete column",
	);
	await settled(page, table, base);
};

export const narrowEditTests = () => {
	for (const width of NARROW)
		test.describe(`table chrome · click and menu edits at ${width}`, () => {
			test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
			test.afterEach(({ page }) => resetRealPost(page));

			test(`both tables add by click and delete by menu, byte-identical at ${width}`, async ({
				page,
			}) => {
				test.setTimeout(180_000);
				const original = await realSource();
				await openRealPost(page);
				await addAndRemove(page, authorTable(page));
				await addAndRemove(page, editorTable(page));
				await waitForSaved(page);
				expect(await readRealPost()).toBe(original);
			});
		});

	for (const width of NARROW)
		for (const theme of THEMES)
			test.describe(`table chrome · sideways-scrolling table at ${width} ${theme}`, () => {
				test.use({
					viewport: { width, height: 900 },
					deviceScaleFactor: 2,
					colorScheme: theme,
				});
				test.afterEach(({ page }) => resetRealPost(page));

				test(`a scrolling table keeps a 16 px add-column bar clear of its text at ${width} ${theme}`, async ({
					page,
				}) => {
					test.setTimeout(180_000);
					await writeRealPost(scrolling(await realSource()));
					await openRealPost(page);
					const table = scrollTable(page);
					await expect(table.locator("xpath=..")).toHaveAttribute(
						"data-postkit-scroll-gutter",
						"",
					);
					const { columns } = await shape(table);
					await hoverCell(page, table, 0, 0);
					const m = await measureHovered(page);
					expect(m.addColumn.right - m.addColumn.left).toBeCloseTo(16, 0);
					expect(m.addColumn.right).toBeLessThanOrEqual(m.viewport);
					expect(
						(await hitSpan(page, ADD_COLUMN_SELECTOR, "x", m.addColumn)).size,
						"add column hit",
					).toBeGreaterThanOrEqual(MIN_HIT);
					expect(await chromeOverText(page, table), "chrome over text").toBe(0);
					expect(
						await page.evaluate(() => document.documentElement.scrollWidth),
					).toBe(m.viewport);
					await shootTable(page, table, `table-scroll-${width}-${theme}`);
					await hoverCell(page, table, 0, 0);
					await page.getByRole("button", { name: "Add column" }).click();
					await settled(page, table, { rows: 2, columns: columns + 1 });
				});
			});
};
