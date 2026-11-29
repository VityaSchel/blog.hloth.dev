import { expect, type Page } from "@playwright/test";
import type { UndoRow } from "../run";
import { press } from "../keys";
import { GALLERY, grid, items, selectItem } from "../gallery/page";

const removeItem = async (page: Page, index: number) => {
	await selectItem(page, index);
	await press(page, "carousel.removeItem");
};

export const rows: UndoRow[] = [
	{
		name: "component deletion · the selected gallery goes with ⌫",
		fixture: "gallery",
		remove: async (page) => {
			await selectItem(page, 0);
			await press(page, "carousel.selectParent");
			await expect(grid(page)).toHaveClass(/is-selected/);
			await page.keyboard.press("Backspace");
			await expect(page.locator(GALLERY)).toHaveCount(0);
		},
	},
	{
		name: "gallery item removal · ⌫ on a selected item",
		fixture: "gallery",
		remove: async (page) => {
			await removeItem(page, 1);
			await expect(items(page)).toHaveCount(2);
		},
	},
	{
		name: "last-item removal · ⌫ on the only item deletes the gallery",
		fixture: "gallery",
		setup: async (page) => {
			for (const left of [2, 1]) {
				await removeItem(page, 1);
				await expect(items(page)).toHaveCount(left);
			}
		},
		remove: async (page) => {
			await removeItem(page, 0);
			await expect(page.locator(GALLERY)).toHaveCount(0);
		},
	},
];
