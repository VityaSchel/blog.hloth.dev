import { expect, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./page-source";
import {
	caretToLineEnd,
	settleFrames,
	syncSelection,
	waitForSaved,
} from "./editor";
import { readRealPost, realSlug, openRealPost } from "./real-post";
import { revealSettled } from "./layout-settle";

export const TABLE_TEXT = "Italics";

export const editorTable = (page: Page) =>
	page.locator(".postkit-content table", { hasText: TABLE_TEXT }).first();

export const cellAt = (table: Locator, row: number, column: number) =>
	table.locator("tr").nth(row).locator("td, th").nth(column);

export const cell = (page: Page, row: number, column: number) =>
	cellAt(editorTable(page), row, column);

export const caretInto = async (page: Page, target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	await target.click({ position: { x: 16, y: box.height / 2 } });
	await syncSelection(page);
	if ((await target.textContent())?.trim()) await caretToLineEnd(page);
};

export const caretCell = (page: Page) =>
	page.evaluate(() => {
		const { $from } = window.__postkit!.view.state.selection;
		for (let depth = $from.depth; depth > 3; depth -= 1)
			if ($from.node(depth).type.name === "tableCell") {
				const table = $from.node(depth - 3);
				let row = $from.index(depth - 2);
				for (let section = 0; section < $from.index(depth - 3); section += 1)
					row += table.child(section).childCount;
				return { row, column: $from.index(depth - 1) };
			}
		return null;
	});

export const caretBlock = (page: Page) =>
	page.evaluate(() => {
		const { $from } = window.__postkit!.view.state.selection;
		return $from.parent.textContent.slice(0, 40);
	});

const grid = (table: Locator) =>
	table.evaluate((element) =>
		Array.from((element as HTMLTableElement).rows).map((row) =>
			Array.from(row.cells).map((entry) => entry.textContent?.trim() ?? ""),
		),
	);

export const editorGrid = (page: Page) => grid(editorTable(page));

export const readPublishedTable = async <T>(
	page: Page,
	read: (table: Locator, reader: Page) => Promise<T>,
) => {
	const reader = await page.context().newPage();
	try {
		await gotoPage(reader, realSlug);
		await settleFrames(reader);
		return await read(
			reader.locator("article table", { hasText: TABLE_TEXT }).first(),
			reader,
		);
	} finally {
		await reader.close();
	}
};

export const expectPageGrid = async (page: Page) => {
	const expected = await editorGrid(page);
	await expect
		.poll(() => readPublishedTable(page, grid), { timeout: 30_000 })
		.toEqual(expected);
};

export const openRealTable = async (page: Page) => {
	await openRealPost(page);
	await revealSettled(page, editorTable(page));
};

export const hoverTable = async (page: Page) => {
	await revealSettled(page, editorTable(page));
	const box = (await editorTable(page).boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 3 });
	await settleFrames(page);
	return box;
};

export const tableSource = (file: string, marker = "_italics_") =>
	file
		.split("\n\n")
		.find((block) => block.startsWith("|") && block.includes(marker)) ?? "";

export const besideTable = (page: Page, offset: number) =>
	editorTable(page).evaluate((table, step) => {
		const { view } = window.__postkit!;
		const $pos = view.state.doc.resolve(view.posAtDOM(table, 0));
		for (let depth = $pos.depth; depth > 0; depth -= 1)
			if ($pos.node(depth).type.name === "table") {
				const parent = $pos.node(depth - 1);
				const sibling = parent.maybeChild($pos.index(depth - 1) + step);
				return sibling?.textContent.slice(0, 40) ?? null;
			}
		return null;
	}, offset);

export const savedTable = async (page: Page, marker?: string) => {
	await waitForSaved(page);
	return tableSource(await readRealPost(), marker);
};
