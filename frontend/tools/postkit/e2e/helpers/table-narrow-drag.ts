import { expect, test, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { resetRealPost, openRealPost } from "./real-post";
import { cellCounts } from "./table-disk";
import type { BarName } from "./table-drag";
import { editorTable, savedTable } from "./table-edit";
import { hoverCell } from "./table-narrow-probe";
import { AUTHOR_TEXT, authorTable, shape } from "./table-narrow-fixtures";
import { THEMES } from "./visual-shots";

const TABLES = [
	{ name: "author", marker: AUTHOR_TEXT, locate: authorTable },
	{ name: "italics", marker: "_italics_", locate: editorTable },
] as const;

const hoverLast = async (page: Page, table: Locator) => {
	const { rows, columns } = await shape(table);
	await hoverCell(page, table, rows - 1, columns - 1);
};

export const clickBar = async (page: Page, table: Locator, name: BarName) => {
	await hoverLast(page, table);
	await page.getByRole("button", { name }).click();
};

const dragBar = async (
	page: Page,
	table: Locator,
	name: BarName,
	offsets: number[],
) => {
	await hoverLast(page, table);
	const box = (await page.getByRole("button", { name }).boundingBox())!;
	const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	await page.mouse.move(start.x, start.y, { steps: 2 });
	await settleFrames(page);
	await page.mouse.down();
	for (const offset of offsets) {
		const x = name === "Add row" ? start.x : start.x + offset;
		const y = name === "Add row" ? start.y + offset : start.y;
		await page.mouse.move(x, y, { steps: 6 });
		await settleFrames(page);
	}
	await page.mouse.up();
	await settleFrames(page);
};

export const narrowDragTests = () => {
	for (const theme of THEMES)
		test.describe(`table chrome · narrow edits on disk ${theme}`, () => {
			test.use({
				viewport: { width: 720, height: 900 },
				deviceScaleFactor: 2,
				colorScheme: theme,
			});

			test.afterEach(({ page }) => resetRealPost(page));

			for (const { name, marker, locate } of TABLES)
				test(`click and drag add and remove rows and columns on the ${name} table at 720 ${theme}`, async ({
					page,
				}) => {
					test.setTimeout(180_000);
					await openRealPost(page);
					const table = locate(page);
					const counts = async () => cellCounts(await savedTable(page, marker));
					const base = await counts();
					await clickBar(page, table, "Add row");
					expect((await counts()).length).toBe(base.length + 1);
					await dragBar(page, table, "Add row", [-20, -40]);
					expect(await counts()).toEqual(base);
					await clickBar(page, table, "Add column");
					expect((await counts())[0]).toBe(base[0] + 1);
					await dragBar(page, table, "Add column", [-70, -140]);
					expect(await counts()).toEqual(base);
					await dragBar(page, table, "Add column", [70, 140]);
					expect((await counts())[0]).toBeGreaterThan(base[0]);
				});
		});
};
