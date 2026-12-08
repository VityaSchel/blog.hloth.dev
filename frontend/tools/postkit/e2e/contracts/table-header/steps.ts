import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { settleFrames } from "../../helpers/editor";
import {
	caretBlock,
	caretCell,
	caretInto,
	cellAt,
} from "../../helpers/table-edit";
import {
	ALIGNED,
	MENU,
	SOLO,
	expectDisk,
	expectSource,
	expectedFile,
	headerSwitch,
	openVariant,
	publishedTableFacts,
	switchHeader,
	table,
	tableFacts,
	undoTo,
} from "./page";

const HEADLESS_ROWS = [
	["Italics", "Bold", "Code"],
	["italics", "bold", "code"],
	["", "", ""],
];

export const offTypeOn = async (context: ContractContext) => {
	const { page, before } = context;
	const errors = collectErrors(page);
	await switchHeader(page, true);
	await expectDisk(context, "off");
	const headless = { head: false, th: 0, rows: HEADLESS_ROWS };
	await expect.poll(() => tableFacts(table(page))).toEqual(headless);
	await expect
		.poll(() => publishedTableFacts(page), { timeout: 30_000 })
		.toEqual(headless);
	await caretInto(page, cellAt(table(page), 0, 0));
	expect(await caretCell(page)).toEqual({ row: 0, column: 0 });
	await page.keyboard.type(" row");
	await expectDisk(context, "typed");
	await page.keyboard.press("Shift+Tab");
	expect(await caretCell(page), "no hidden cell before the first").toEqual({
		row: 0,
		column: 0,
	});
	await page.keyboard.press("ArrowUp");
	expect(await caretCell(page), "ArrowUp leaves the table").toBeNull();
	expect(await caretBlock(page)).toBe("Output");
	await expectDisk(context, "typed");
	await switchHeader(page, false);
	await expectDisk(context, "on");
	await expect
		.poll(() => tableFacts(table(page)))
		.toMatchObject({ head: true, th: 3 });
	await undoTo(context, await expectedFile("typed"), "⌘Z turns it off");
	await undoTo(context, await expectedFile("off"), "⌘Z takes the typing");
	await undoTo(context, before, "⌘Z gives the header back");
	expect(errors, "console errors and page errors").toEqual([]);
};

export const oneRow = async (context: ContractContext) => {
	const { page } = context;
	const source = await openVariant(context, SOLO);
	await expect
		.poll(() => tableFacts(table(page, "Solo")))
		.toEqual({ head: true, th: 2, rows: [["Solo", "Row"]] });
	await switchHeader(page, true, "Solo");
	await expectDisk(context, "solo-off");
	await expect
		.poll(() => tableFacts(table(page, "Solo")))
		.toEqual({ head: false, th: 0, rows: [["Solo", "Row"]] });
	await switchHeader(page, false, "Solo");
	await expectSource(context, source, "on gives the one-row table back");
	await undoTo(context, await expectedFile("solo-off"), "⌘Z turns it off");
	await undoTo(context, source, "⌘Z gives the header back");
};

const aligns = (context: ContractContext) =>
	table(context.page, "Left").evaluate((element) =>
		Array.from((element as HTMLTableElement).rows).map((row) =>
			Array.from(row.cells).map((cell) => cell.getAttribute("align")),
		),
	);

export const alignmentKept = async (context: ContractContext) => {
	const { page } = context;
	const source = await openVariant(context, ALIGNED);
	await switchHeader(page, true, "Left");
	await expectDisk(context, "aligned-off");
	const row = ["left", "center", "right"];
	await expect.poll(() => aligns(context)).toEqual([row, row]);
	await switchHeader(page, false, "Left");
	await expectSource(context, source, "on keeps every alignment marker");
	await undoTo(context, await expectedFile("aligned-off"), "⌘Z turns it off");
};

export const keyboardRoute = async (context: ContractContext) => {
	const { page, before } = context;
	const menu = page.locator(MENU);
	const toggleBy = async (key: string) => {
		await page.keyboard.press("Meta+/");
		await expect(menu).toBeVisible();
		await settleFrames(page);
		await page.keyboard.press("ArrowDown");
		await expect(headerSwitch(page)).toBeFocused();
		await page.keyboard.press(key);
		await expect(menu).toBeHidden();
		await settleFrames(page);
	};
	await caretInto(page, cellAt(table(page), 1, 1));
	await toggleBy("Space");
	await expectDisk(context, "off");
	await toggleBy("Enter");
	await expectSource(context, before, "Enter switches the header back on");
};
