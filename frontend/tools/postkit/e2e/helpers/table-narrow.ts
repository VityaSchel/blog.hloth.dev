import { expect, test, type Locator, type Page } from "@playwright/test";
import {
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "./real-post";
import { cellCounts } from "./table-disk";
import { editorTable, savedTable } from "./table-edit";
import {
	ADD_COLUMN_SELECTOR,
	ADD_ROW_SELECTOR,
	CHROME_BESIDE_INSIDE_BAR,
	chromeOverText,
	expectGripHits,
	expectHandleClearOfRowGrip,
	HANDLE_SELECTOR,
	hitSpan,
	hoverCell,
	measureHovered,
	MIN_HIT,
	textUnder,
} from "./table-narrow-probe";
import {
	authorTable,
	shape,
	shootTable,
	widened,
} from "./table-narrow-fixtures";
import { narrowEditTests } from "./table-narrow-cases";
import { narrowDragTests } from "./table-narrow-drag";
import { narrowSweepTests } from "./table-narrow-sweep";
import {
	exactHit,
	expectGripLook,
	expectGutter,
	plusClearance,
} from "./table-narrow-style";
import { THEMES } from "./visual-shots";

const WIDTHS = [700, 720, 1280, 1600];
const NARROW = 720;

const expectLayout = async (page: Page, table: Locator) => {
	const { rows, columns } = await shape(table);
	const settled = (check: () => Promise<void>) =>
		expect(check).toPass({ timeout: 10_000, intervals: [250, 500, 1000] });
	await settled(async () => {
		await hoverCell(page, table, 0, 0);
		const box = (await table.boundingBox())!;
		await expectGutter(page, table);
		await expectGripLook(page);
		await expectHandleClearOfRowGrip(page);
		const head = await measureHovered(page);
		expect(head.handle!.left).toBeGreaterThanOrEqual(0);
		expect(box.x - head.handle!.right).toBeLessThanOrEqual(24);
		expect(
			(await hitSpan(page, HANDLE_SELECTOR, "x", head.handle!)).size,
			"block actions hit; until 2026-11-20 the Phase E table row grip may cover 4 px of it",
		).toBeGreaterThanOrEqual(MIN_HIT - 4);
	});
	const box = (await table.boundingBox())!;
	for (let row = 0; row < rows; row += 1)
		await settled(async () => {
			await hoverCell(page, table, row, 0);
			const m = await expectGripHits(page, `row ${row}`);
			const edge = (await table.boundingBox())!.x;
			expect(m.rowGrip.right - m.rowGrip.left).toBeCloseTo(14, 0);
			expect(m.rowGrip.bottom - m.rowGrip.top).toBeCloseTo(22, 0);
			expect(
				Math.abs((m.rowGrip.left + m.rowGrip.right) / 2 - edge),
			).toBeLessThanOrEqual(0.5);
			expect(await chromeOverText(page, table, row, 0), `row ${row} text`).toBe(
				0,
			);
		});
	for (let column = 0; column < columns; column += 1)
		await settled(async () => {
			await hoverCell(page, table, 0, column);
			const m = await expectGripHits(page, `column ${column}`);
			const top = (await table.boundingBox())!.y;
			expect(
				Math.abs((m.columnGrip.top + m.columnGrip.bottom) / 2 - top),
			).toBeLessThanOrEqual(0.5);
			expect(
				await chromeOverText(page, table, 0, column),
				`column ${column} text`,
			).toBe(0);
		});
	await hoverCell(page, table, rows - 1, columns - 1);
	const m = await measureHovered(page);
	expect(m.addColumn.right).toBeLessThanOrEqual(m.viewport);
	expect(
		(await hitSpan(page, ADD_COLUMN_SELECTOR, "x", m.addColumn)).size,
	).toBeGreaterThanOrEqual(MIN_HIT);
	const hit = await exactHit(page, ADD_COLUMN_SELECTOR);
	expect(
		hit.width,
		`add column hit ${JSON.stringify(hit)}`,
	).toBeGreaterThanOrEqual(MIN_HIT);
	expect(hit.to).toBeLessThanOrEqual(m.viewport);
	const addRow = await hitSpan(page, ADD_ROW_SELECTOR, "y", m.addRow);
	const below = await table.evaluate((element) => {
		const next = element.closest(".postkit-content > *")?.nextElementSibling;
		return [
			element.getBoundingClientRect().bottom,
			next?.getBoundingClientRect().top,
		];
	});
	expect(
		addRow.size,
		`add row hit ${JSON.stringify({ addRow, bar: m.addRow, below })}`,
	).toBeGreaterThanOrEqual(MIN_HIT);
	const chrome = m.inside ? CHROME_BESIDE_INSIDE_BAR : undefined;
	expect(await chromeOverText(page, table, null, null, chrome)).toBe(0);
	if (m.inside) {
		expect(await textUnder(table, m.addColumn)).toBe(0);
		expect(m.addColumn.right).toBeLessThanOrEqual(box.x + box.width + 0.5);
		expect(
			await plusClearance(table),
			"+ clear of row borders",
		).toBeGreaterThanOrEqual(7);
	}
	return m;
};

export const narrowTableTests = () => {
	for (const width of WIDTHS)
		for (const theme of THEMES)
			test.describe(`table chrome · ${width} ${theme}`, () => {
				test.use({
					viewport: { width, height: 900 },
					deviceScaleFactor: 2,
					colorScheme: theme,
				});

				test(`grips, handle and + bars sit clear of text at ${width} ${theme}`, async ({
					page,
				}) => {
					test.setTimeout(180_000);
					await openRealPost(page);
					await expectLayout(page, authorTable(page));
					await hoverCell(page, authorTable(page), 0, 0);
					await shootTable(
						page,
						authorTable(page),
						`table-chrome-${width}-${theme}`,
					);
				});

				test(`a table too wide for an outside + column bar keeps it inside its padding at ${width} ${theme}`, async ({
					page,
				}) => {
					test.setTimeout(180_000);
					await writeRealPost(widened(await realSource()));
					try {
						await openRealPost(page);
						const m = await expectLayout(page, editorTable(page));
						if (width <= NARROW)
							expect(m.inside, `inside bar at ${width}`).toBe(true);
						await shootTable(
							page,
							editorTable(page),
							`table-wide-${width}-${theme}`,
						);
						if (width > NARROW) return;
						const before = cellCounts(await savedTable(page))[0];
						await page.getByRole("button", { name: "Add column" }).click();
						expect(cellCounts(await savedTable(page))[0]).toBe(before + 1);
					} finally {
						await resetRealPost(page);
					}
				});
			});

	narrowDragTests();
	narrowSweepTests();
	narrowEditTests();
};
