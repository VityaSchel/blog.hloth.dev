import { expect, test, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "../helpers/editor";
import { caretCell, cell, openRealTable } from "../helpers/table-edit";

const TABLE_CHROME = ["Row actions", "Column actions", "Add row", "Add column"];

test.use({ viewport: { width: 1280, height: 1600 } });

const centerOf = async (page: Page, row: number, column: number) => {
	const box = (await cell(page, row, column).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const expectTableChrome = async (page: Page) => {
	for (const name of TABLE_CHROME)
		await expect(page.getByRole("button", { name })).toBeVisible();
};

test.describe("real post · table grips across clicks", () => {
	test.beforeEach(async ({ page }) => openRealTable(page));

	test("grips and + bars stay after a click or a drag-select with the pointer still", async ({
		page,
	}) => {
		const target = await centerOf(page, 1, 1);
		await page.mouse.move(target.x, target.y, { steps: 3 });
		await settleFrames(page);
		await expectTableChrome(page);

		await page.mouse.down();
		await settleFrames(page);
		await page.mouse.up();
		await syncSelection(page);
		expect(await caretCell(page)).toEqual({ row: 1, column: 1 });
		await expectTableChrome(page);

		const from = await centerOf(page, 2, 0);
		const to = await centerOf(page, 2, 1);
		await page.mouse.move(from.x - 30, from.y, { steps: 3 });
		await page.mouse.down();
		await page.mouse.move(to.x, to.y, { steps: 8 });
		await page.mouse.up();
		await settleFrames(page);
		await page.mouse.click(to.x, to.y);
		await syncSelection(page);
		expect(await caretCell(page)).toEqual({ row: 2, column: 1 });
		await expectTableChrome(page);

		await page.getByRole("button", { name: "Row actions" }).click();
		await expect(
			page
				.getByRole("menu", { name: "Row actions" })
				.getByRole("menuitem", { name: "Insert below" }),
		).toBeVisible();
		await page.keyboard.press("Escape");
	});
});
