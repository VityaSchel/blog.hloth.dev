import { expect, type Locator, type Page } from "@playwright/test";
import { readPublishedTable } from "./table-edit";
import { shape } from "./table-narrow-fixtures";
import { chromeOverText } from "./table-narrow-probe";
import { expectBarReach } from "./table-session";

const pageSpread = (page: Page) =>
	page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		viewport: document.documentElement.clientWidth,
		scrollX: window.scrollX,
	}));

export const expectPageFits = async (page: Page, label: string) => {
	const spread = await pageSpread(page);
	expect(spread.scrollWidth, `${label} document width`).toBe(spread.viewport);
	expect(spread.scrollX, `${label} window scrollX`).toBe(0);
};

export const tableOverflow = (table: Locator) =>
	table.evaluate((element) => {
		const scroller = element.closest(".table-scroll")!;
		return scroller.scrollWidth - scroller.clientWidth;
	});

export const expectWideChrome = async (
	page: Page,
	table: Locator,
	label: string,
) => {
	const m = await expectBarReach(page, table, label);
	expect(m.addRow.left, `${label} add row in view`).toBeGreaterThanOrEqual(0);
	expect(m.addRow.right, `${label} add row in view`).toBeLessThanOrEqual(
		m.viewport,
	);
	expect(m.addColumn.right, `${label} add column in view`).toBeLessThanOrEqual(
		m.viewport,
	);
	expect(await chromeOverText(page, table), `${label} chrome over text`).toBe(
		0,
	);
	await expectPageFits(page, label);
	return m;
};

export const publishedSpread = (page: Page) =>
	readPublishedTable(page, async (table, reader) => {
		const box = (await table.locator("xpath=..").boundingBox())!;
		return {
			...(await pageSpread(reader)),
			columns: (await shape(table)).columns,
			overflow: await tableOverflow(table),
			right: box.x + box.width,
		};
	});
