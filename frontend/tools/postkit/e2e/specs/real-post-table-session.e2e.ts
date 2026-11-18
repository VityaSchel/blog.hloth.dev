import { expect, test } from "@playwright/test";
import { settleFrames } from "../helpers/editor";
import { resetRealPost } from "../helpers/real-post";
import { editorTable, openRealTable } from "../helpers/table-edit";
import { shape } from "../helpers/table-narrow-fixtures";
import { measureHovered } from "../helpers/table-narrow-probe";
import {
	addHeadedColumn,
	cellUnderPointer,
	clickIntoCell,
	expectBarReach,
	expectDiskShape,
	expectGripsOn,
	hoverVisible,
	shootSession,
	slideAlongInsideBar,
	visibleCell,
} from "../helpers/table-session";
import { expectScrolledRowGrip, scrollLeftOf } from "../helpers/table-scrolled";
import {
	expectPageFits,
	expectWideChrome,
	publishedSpread,
	tableOverflow,
} from "../helpers/table-wide";
import { THEMES } from "../helpers/visual-shots";

const WIDE = 8;
const MOST = 16;
const SCROLL = 220;
const DESKTOP_WIDE = 14;

for (const theme of THEMES)
	test.describe(`table chrome · one session at 720 ${theme}`, () => {
		test.use({
			viewport: { width: 720, height: 900 },
			deviceScaleFactor: 2,
			colorScheme: theme,
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test(`widening, filling and scrolling keep grips and + bars reachable at 720 ${theme}`, async ({
			page,
		}) => {
			test.setTimeout(300_000);
			await openRealTable(page);
			const table = editorTable(page);
			while ((await shape(table)).columns < WIDE) {
				await addHeadedColumn(page, table);
				await expectBarReach(
					page,
					table,
					`${(await shape(table)).columns} headed`,
				);
			}
			expect((await measureHovered(page)).inside).toBe(true);
			await slideAlongInsideBar(page, table, 1);
			await shootSession(page, table, `session-${theme}-720-wide`);
			const { rows, columns } = await shape(table);
			await page.getByRole("button", { name: "Add column" }).click();
			await expect
				.poll(() => shape(table))
				.toEqual({ rows, columns: columns + 1 });
			await expect
				.poll(async () => (await visibleCell(table, 0, columns)).whole)
				.toBe(true);
			await expectBarReach(page, table, "empty last column");
			await shootSession(page, table, `session-${theme}-720-empty-column`);
			expect(await clickIntoCell(page, table, 1, columns)).toEqual({
				row: 1,
				column: columns,
			});
			expect((await shape(table)).columns).toBe(columns + 1);
			await expectDiskShape(page);

			const overflow = () => tableOverflow(table);
			while ((await overflow()) < SCROLL && (await shape(table)).columns < MOST)
				await addHeadedColumn(page, table);
			expect(await overflow()).toBeGreaterThanOrEqual(SCROLL);
			await expectBarReach(page, table, "scrolling");
			const scrollLeft = () => scrollLeftOf(table);
			const row = await visibleCell(table, 1, 0);
			await page.mouse.move((row.left + row.right) / 2, row.y, { steps: 3 });
			await page.mouse.wheel(-10 * SCROLL, 0);
			await expect.poll(scrollLeft).toBe(0);
			const start = await hoverVisible(page, table, 1, 2);
			await expectGripsOn(page, table, 1, 2, "before scroll");
			await page.mouse.wheel(SCROLL, 0);
			await expect.poll(scrollLeft).toBeGreaterThan(SCROLL / 2);
			await settleFrames(page);
			const under = (await cellUnderPointer(page, start.x, start.y))!;
			await expectGripsOn(page, table, under.row, under.column, "after scroll");
			await expectScrolledRowGrip(page, table, "after scroll");
			await shootSession(page, table, `session-${theme}-720-scrolled`);
			const { columns: total } = await shape(table);
			const hidden = async (column: number) => {
				const at = await visibleCell(table, 0, column);
				return at.to - at.from < 1;
			};
			let first = 0;
			while (await hidden(first)) first += 1;
			await hoverVisible(page, table, 0, first);
			await expectGripsOn(page, table, 0, first, "first visible column");
			await expectScrolledRowGrip(page, table, "first visible column");
			await shootSession(page, table, `session-${theme}-720-scrolled-first`);
			expect(first).toBeLessThan(total);
			await expectDiskShape(page);

			await page.setViewportSize({ width: 1280, height: 900 });
			await settleFrames(page);
			await expectBarReach(page, table, "1280");
			await expectPageFits(page, "1280");
			await shootSession(page, table, `session-${theme}-1280`);
		});
	});

for (const theme of THEMES)
	test.describe(`table chrome · one session at 1280 ${theme}`, () => {
		test.use({
			viewport: { width: 1280, height: 900 },
			deviceScaleFactor: 2,
			colorScheme: theme,
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test(`a table widened past the content column scrolls itself at 1280 ${theme}`, async ({
			page,
		}) => {
			test.setTimeout(300_000);
			await openRealTable(page);
			const table = editorTable(page);
			await expectPageFits(page, "opened");
			while ((await shape(table)).columns < DESKTOP_WIDE) {
				await addHeadedColumn(page, table);
				const { columns } = await shape(table);
				const m = await expectWideChrome(page, table, `${columns} headed`);
				if ((await tableOverflow(table)) > 0)
					expect(m.inside, `${columns} headed bar outside`).toBe(false);
			}
			expect(await tableOverflow(table)).toBeGreaterThan(0);
			await shootSession(page, table, `session-${theme}-1280-wide`);
			const scrollLeft = () => scrollLeftOf(table);
			const last = (await shape(table)).columns - 1;
			const start = await hoverVisible(page, table, 1, last);
			await page.mouse.wheel(-10 * SCROLL, 0);
			await expect.poll(scrollLeft).toBe(0);
			await page.mouse.wheel(SCROLL, 0);
			await expect.poll(scrollLeft).toBeGreaterThan(SCROLL / 2);
			await settleFrames(page);
			await expectPageFits(page, "wheel");
			const under = (await cellUnderPointer(page, start.x, start.y))!;
			await expectGripsOn(page, table, under.row, under.column, "wheel");
			await expectScrolledRowGrip(page, table, "wheel");
			await shootSession(page, table, `session-${theme}-1280-scrolled`);
			await expectDiskShape(page);
			await expect
				.poll(async () => (await publishedSpread(page)).columns, {
					timeout: 30_000,
				})
				.toBe(last + 1);
			const published = await publishedSpread(page);
			console.log(`[table-session] published ${JSON.stringify(published)}`);
			expect(published.scrollWidth).toBe(published.viewport);
			expect(published.overflow).toBeGreaterThan(0);
			expect(published.right).toBeLessThanOrEqual(published.viewport);
		});
	});
