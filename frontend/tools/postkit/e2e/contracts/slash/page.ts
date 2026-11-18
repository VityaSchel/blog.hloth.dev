import { expect, type Page } from "@playwright/test";
import { settleFrames, snapshot, syncSelection } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";

export const SLASH = "[data-postkit-palette=slash]";
export const LAST = "Last paragraph after the components.";

export const palette = (page: Page) => page.locator(SLASH);

export const options = (page: Page) => palette(page).getByRole("option");

export const highlighted = (page: Page) =>
	palette(page).locator("[role=option][aria-selected=true]");

export const typeKeys = async (page: Page, keys: string) => {
	for (const key of keys)
		await page.keyboard.press(key === " " ? "Space" : key);
	await settleFrames(page);
};

export const erase = async (page: Page, times: number) => {
	for (let step = 0; step < times; step += 1)
		await page.keyboard.press("Backspace");
	await settleFrames(page);
};

export const freshLine = async ({ page, caretAt }: ContractContext) => {
	await caretAt(LAST);
	await page.keyboard.press("Enter");
	await syncSelection(page);
};

export const expectOpen = async (page: Page, rows?: number) => {
	await expect(palette(page)).toBeVisible();
	if (rows !== undefined) await expect(options(page)).toHaveCount(rows);
};

export const expectClosed = (page: Page) => expect(palette(page)).toBeHidden();

const head = async (page: Page) => (await snapshot(page)).selection.from;

export const stepUntil = async (
	page: Page,
	key: "ArrowLeft" | "ArrowRight",
	reached: (head: number) => boolean,
) => {
	for (let step = 0; step < 12; step += 1) {
		await page.keyboard.press(key);
		await syncSelection(page);
		if (reached(await head(page))) return;
	}
	throw new Error(`${key} never reached the target position`);
};

export const slashAt = (page: Page) =>
	page.evaluate(() => {
		const { state } = window.__postkit!.view;
		const { $head } = state.selection;
		const before = $head.parent.textBetween(0, $head.parentOffset);
		return $head.start() + before.lastIndexOf("/");
	});
