import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import {
	releaseEditor,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { handleOwns } from "../../helpers/handle-owner";
import { gotoPage } from "../../helpers/page-source";
import { realSlug } from "../../helpers/real-post";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";

export const MENU = "[role=menu][aria-label='Block actions']";
export const TABLE = [
	"| Italics   | Bold     | Code   |",
	"| --------- | -------- | ------ |",
	"| _italics_ | **bold** | `code` |",
	"|           |          |        |",
].join("\n");
export const TABLE_RANGE = "`code` |\n|           |          |        |";
export const SOLO = "| Solo | Row |\n| ---- | --- |";
export const ALIGNED = [
	"| Left | Center | Right |",
	"| :--- | :----: | ----: |",
	"| a    |   b    |     c |",
].join("\n");

export const table = (page: Page, text = "Italics") =>
	page.locator(".postkit-content table", { hasText: text }).first();

export const headerSwitch = (page: Page) =>
	page
		.locator(MENU)
		.getByRole("menuitemcheckbox", { name: "Header row", exact: true });

export const openTableMenu = async (page: Page, text = "Italics") => {
	const target = table(page, text);
	await target.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	const box = (await target.locator("td, th").first().boundingBox())!;
	await page.mouse.move(1, 1);
	await settleFrames(page);
	await page.mouse.move(box.x + 8, box.y + box.height / 2, { steps: 3 });
	await expect.poll(() => handleOwns(target)).toBe(true);
	await page.getByRole("button", { name: "Block actions" }).click();
	await expect(page.locator(MENU)).toBeVisible();
	await settleFrames(page);
};

export const switchHeader = async (
	page: Page,
	from: boolean,
	text?: string,
) => {
	await openTableMenu(page, text);
	await expect(headerSwitch(page)).toHaveAttribute("aria-checked", `${from}`);
	await headerSwitch(page).click();
	await expect(page.locator(MENU)).toBeHidden();
	await settleFrames(page);
};

export type TableFacts = { head: boolean; th: number; rows: string[][] };

export const tableFacts = (target: Locator): Promise<TableFacts> =>
	target.evaluate((element) => {
		const root = element as HTMLTableElement;
		return {
			head: root.tHead !== null,
			th: root.querySelectorAll("th").length,
			rows: Array.from(root.rows).map((row) =>
				Array.from(row.cells).map((cell) => cell.textContent?.trim() ?? ""),
			),
		};
	});

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `table-header.${name}.mdx`), "utf8");

export const expectSource = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export const expectDisk = async (context: ContractContext, name: string) =>
	expectSource(
		context,
		await expectedFile(name),
		`disk equals table-header.${name}`,
	);

export const undoTo = async (
	context: ContractContext,
	source: string,
	message: string,
) => {
	await context.page.evaluate(() => window.__postkit!.view.focus());
	await press(context.page, "history.undo");
	await expectSource(context, source, message);
};

export const openVariant = async (
	{ page, before }: ContractContext,
	replacement: string,
) => {
	if (!before.includes(TABLE))
		throw new Error("the real post lost its Italics table");
	const fixture = useFixture("markdown");
	const source = before.replace(TABLE, replacement);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const publishedTableFacts = async (page: Page) => {
	const reader = await page
		.context()
		.browser()!
		.newContext({ baseURL: new URL(page.url()).origin });
	try {
		const tab = await reader.newPage();
		await gotoPage(tab, realSlug);
		await settleFrames(tab);
		return await tableFacts(
			tab.locator("article table", { hasText: "Italics" }).first(),
		);
	} finally {
		await reader.close();
	}
};
