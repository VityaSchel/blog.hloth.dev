import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import { press } from "../keys";
import {
	erase,
	expectClosed,
	expectOpen,
	freshLine,
	palette,
	typeKeys,
} from "./page";

const SENTENCE = "Run cd /tmp and ls /usr/bin";

export const pathSentence = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, SENTENCE);
	await expectClosed(page);
	await page.keyboard.press("Enter");
	await typeKeys(page, "and more text");
	await waitForSaved(page);
	const disk = await context.readDisk();
	expect(disk).toContain(`\n\n${SENTENCE}\n\nand more text\n`);
	expect(disk.split("\n").filter((line) => line.startsWith("|"))).toEqual([]);
	await expect(page.locator(".postkit-content table")).toHaveCount(0);
};

const caretRight = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		return view.coordsAtPos(view.state.selection.head, -1).right;
	});

const lineBox = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		const block = view.nodeDOM(view.state.selection.$head.before());
		const { left, right } = (block as HTMLElement).getBoundingClientRect();
		return { left, right };
	});

const slashLine = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		const { $head } = view.state.selection;
		const slash = view.coordsAtPos($head.pos - 1, 1);
		const space = view.coordsAtPos($head.pos - 2, 1);
		return { wrapped: slash.top >= space.bottom - 2, left: slash.left };
	});

const slashAtWrap = async (page: Page) => {
	await typeKeys(page, "/");
	for (let filler = 0; filler < 40; filler += 1) {
		if ((await slashLine(page)).wrapped) return;
		await erase(page, filler === 0 ? 1 : 2);
		await typeKeys(page, "i ");
		await typeKeys(page, "/");
	}
	throw new Error("the / never landed at a wrap point");
};

export const wrapGap = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	const { left, right: edge } = await lineBox(page);
	for (let word = 0; word < 60; word += 1) {
		if ((await caretRight(page)) > edge - 80) break;
		await typeKeys(page, "word ");
	}
	await slashAtWrap(page);
	await expectOpen(page);
	await settleFrames(page);
	const line = await slashLine(page);
	expect(line.wrapped, "the / starts a new line").toBe(true);
	expect(Math.abs(line.left - left), "the / starts the line").toBeLessThan(2);
	const box = (await palette(page).boundingBox())!;
	const width = page.viewportSize()!.width;
	expect(width - (box.x + box.width)).toBeGreaterThanOrEqual(15.5);
	expect(box.x).toBeGreaterThanOrEqual(15.5);
};

export const undoRedo = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/");
	await expectOpen(page);
	await press(page, "history.undo");
	await expectClosed(page);
	await press(page, "history.redo");
	await settleFrames(page);
	await expectClosed(page);
	await typeKeys(page, "h");
	await expectOpen(page);
};

export const wrapAround = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/he");
	const rows = palette(page).getByRole("option");
	const count = await rows.count();
	const selected = palette(page).locator("[role=option][aria-selected=true]");
	await expect(selected).toHaveAccessibleName("Heading 1");
	await page.keyboard.press("ArrowUp");
	await expect(selected).toHaveAccessibleName(
		(await rows.nth(count - 1).getAttribute("aria-label"))!,
	);
	await page.keyboard.press("ArrowDown");
	await expect(selected).toHaveAccessibleName("Heading 1");
	await page.keyboard.press("Enter");
	await expectClosed(page);
	await expect(page.locator(".postkit-content h1")).toHaveCount(1);
};
