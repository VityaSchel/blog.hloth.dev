import { expect, type Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import { hoverBlockStart } from "../../helpers/real-post";

export const INSERT = "[data-postkit-palette=insert]";
export const SECOND = "Second paragraph with";
export const THIRD = "Third paragraph closes the prose.";

export const palette = (page: Page) => page.locator(INSERT);

export const paragraph = (page: Page, text: string) =>
	page.locator(".postkit-content > p", { hasText: text }).first();

export const openFromGrip = async (page: Page, at = SECOND) => {
	await hoverBlockStart(page, paragraph(page, at));
	const plus = page.locator(
		"[data-postkit-handle] [aria-label='Insert below']",
	);
	if (await plus.isVisible()) await plus.click();
	else {
		await page.locator("[data-postkit-handle] [aria-haspopup=menu]").click();
		await page.getByRole("menuitem", { name: "Insert below" }).click();
	}
	await expect(palette(page)).toBeVisible();
	await settleFrames(page);
};

export const choose = (page: Page, label: string) =>
	palette(page).getByRole("option", { name: label, exact: true }).click();
