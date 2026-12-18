import { expect, test, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import {
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "./real-post";
import { editorTable } from "./table-edit";
import {
	ADD_COLUMN_SELECTOR,
	hoverCell,
	measureHovered,
	MIN_HIT,
	textUnder,
} from "./table-narrow-probe";
import { shape, widened } from "./table-narrow-fixtures";
import { exactHit } from "./table-narrow-style";

const FROM = 660;
const TO = 724;
const STEP = 4;

const textRight = (page: Page) =>
	editorTable(page).evaluate((element) => {
		const range = document.createRange();
		let right = -Infinity;
		for (const cell of Array.from(element.querySelectorAll("td, th"))) {
			range.selectNodeContents(cell);
			for (const rect of Array.from(range.getClientRects()))
				if (rect.width > 0) right = Math.max(right, rect.right);
		}
		return right;
	});

export const narrowSweepTests = () =>
	test.describe("table chrome · inside add-column bar width sweep", () => {
		test.use({ viewport: { width: TO, height: 900 }, deviceScaleFactor: 2 });

		test(`the inside + column bar keeps a 24 px hit clear of text from ${FROM} to ${TO} px`, async ({
			page,
		}) => {
			test.setTimeout(600_000);
			await writeRealPost(widened(await realSource()));
			try {
				await openRealPost(page);
				const table = editorTable(page);
				for (let width = FROM; width <= TO; width += STEP) {
					await page.setViewportSize({ width, height: 900 });
					await settleFrames(page);
					const { rows, columns } = await shape(table);
					await hoverCell(page, table, rows - 1, columns - 1);
					const m = await measureHovered(page);
					const label = `at ${width}`;
					expect(m.inside, label).toBe(true);
					const box = (await table.boundingBox())!;
					expect(m.addColumn.right, label).toBeLessThanOrEqual(
						box.x + box.width + 0.5,
					);
					const hit = await exactHit(page, ADD_COLUMN_SELECTOR);
					const text = Math.floor(await textRight(page)) + 1;
					expect(Math.floor(hit.from), label).toBeGreaterThanOrEqual(text);
					expect(hit.to, label).toBeLessThanOrEqual(m.viewport);
					expect(
						hit.width,
						`${label} ${JSON.stringify(hit)}`,
					).toBeGreaterThanOrEqual(Math.min(MIN_HIT, m.viewport - text));
					expect(await textUnder(table, m.addColumn), label).toBe(0);
					console.log(
						`[table-sweep] ${width} bar ${m.addColumn.left.toFixed(2)}..${m.addColumn.right.toFixed(2)} hit ${hit.from.toFixed(2)}..${hit.to.toFixed(2)} (${hit.width.toFixed(2)}) text ${text}`,
					);
				}
			} finally {
				await resetRealPost(page);
			}
		});
	});
