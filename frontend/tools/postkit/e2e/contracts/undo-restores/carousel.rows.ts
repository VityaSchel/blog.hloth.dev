import { expect, type Page } from "@playwright/test";
import type { UndoRow } from "../run";
import { press } from "../keys";
import { CAROUSEL, items, selectItem, strip } from "../carousel/page";

const removeItem = async (page: Page, index: number) => {
	await selectItem(page, index);
	await press(page, "carousel.removeItem");
};

export const rows: UndoRow[] = [
	{
		name: "component deletion · the selected carousel goes with ⌫",
		fixture: "carousel",
		remove: async (page) => {
			await selectItem(page, 0);
			await press(page, "carousel.selectParent");
			await expect(strip(page)).toHaveClass(/is-selected/);
			await page.keyboard.press("Backspace");
			await expect(page.locator(CAROUSEL)).toHaveCount(0);
		},
	},
	{
		name: "carousel item removal · ⌫ on a selected item",
		fixture: "carousel",
		remove: async (page) => {
			await removeItem(page, 1);
			await expect(items(page)).toHaveCount(1);
		},
	},
	{
		name: "last-item removal · ⌫ on the only item deletes the carousel",
		fixture: "carousel",
		setup: (page) => removeItem(page, 1),
		remove: async (page) => {
			await removeItem(page, 0);
			await expect(page.locator(CAROUSEL)).toHaveCount(0);
		},
	},
];
