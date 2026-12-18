import { test, type Locator, type Page } from "@playwright/test";

export const AUTHOR_TEXT = "asdasda";

export const authorTable = (page: Page) =>
	page.locator(".postkit-content table", { hasText: AUTHOR_TEXT }).first();

const withOutputTable = (table: string) => (source: string) =>
	source.replace(
		/(### Output\n\n)\| Italics[^]*?(?=\n\n)/,
		(_match, lead: string) => `${lead}${table}`,
	);

const WIDE_TABLE = [
	"| Italics | Bold | Code | Header four | Header five | Header six | Header seven |",
	"| --- | --- | --- | --- | --- | --- | --- |",
	"| _italics_ | **bold** | `code` | four | five | six | seven |",
].join("\n");

export const widened = withOutputTable(WIDE_TABLE);

export const shape = (table: Locator) =>
	table.evaluate((element) => {
		const rows = (element as HTMLTableElement).rows;
		return { rows: rows.length, columns: rows[0].cells.length };
	});

export const shootTable = async (
	page: Page,
	table: Locator,
	name: string,
	maxHeight = Infinity,
) => {
	const box = (await table.boundingBox())!;
	await page.screenshot({
		path: test.info().outputPath(`${name}.png`),
		clip: {
			x: 0,
			y: Math.max(0, box.y - 40),
			width: page.viewportSize()!.width,
			height: Math.min(box.height + 80, maxHeight),
		},
	});
};

const SCROLL_COLUMNS = 12;

const SCROLL_TABLE = [
	`| ${Array.from({ length: SCROLL_COLUMNS }, (_, at) => `Long heading ${at + 1}`).join(" | ")} |`,
	`| ${Array.from({ length: SCROLL_COLUMNS }, () => "---").join(" | ")} |`,
	`| ${Array.from({ length: SCROLL_COLUMNS }, (_, at) => `cell_${at + 1}_wide_word`).join(" | ")} |`,
].join("\n");

export const scrolling = withOutputTable(SCROLL_TABLE);
