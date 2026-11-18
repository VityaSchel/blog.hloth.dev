import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import { GRIP, PALETTE, grip, hoverOn } from "../block-gutter/page";

export const MENU = "[role=menu][aria-label='Block actions']";
export const HEADING = "First heading";
export const FIRST = "First paragraph";
export const SECOND = "Second paragraph with";
export const THIRD = "Third paragraph closes";
export const LAST = "Last paragraph after";
export { GRIP, PALETTE };

export const menu = (page: Page) => page.locator(MENU);

export const pressGrip = async (page: Page, shift = false) => {
	const box = (await grip(page).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	if (shift) await page.keyboard.down("Shift");
	await page.mouse.down();
	await page.mouse.up();
	if (shift) await page.keyboard.up("Shift");
};

export const gripMenu = async (page: Page, text: string) => {
	await hoverOn(page, text);
	await pressGrip(page);
	await expect(menu(page)).toBeVisible();
	await settleFrames(page);
};

export const row = (surface: Locator, name: string | RegExp) =>
	surface.getByRole("menuitem", { name }).first();

export const targetText = (page: Page) =>
	page.evaluate(() => {
		const { state } = window.__postkit!.view;
		return state.doc.nodeAt(state.selection.from)?.textContent ?? null;
	});

export const pickDivider = (page: Page) =>
	page
		.locator(PALETTE)
		.getByRole("option", { name: "Divider", exact: true })
		.click();

export const paletteAtGrip = async (page: Page) => {
	const palette = page.locator(PALETTE);
	await expect(palette).toBeVisible();
	await expect(grip(page)).toHaveAttribute("aria-expanded", "true");
};
