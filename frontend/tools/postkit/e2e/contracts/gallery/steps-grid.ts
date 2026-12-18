import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { missingFiles } from "../../helpers/contract-page";
import { visibleToastCounts } from "../../helpers/toast-watch";
import {
	AFTER,
	expectDisk,
	expectRestored,
	GALLERY,
	grid,
	items,
	placed,
	selectedIndex,
	selectGallery,
	selectionType,
	selectItem,
} from "./page";
import { undoThenRedo } from "./undo";

export const arrowsStepAndStop = async ({ page }: ContractContext) => {
	await selectItem(page, 0);
	await press(page, "carousel.prev");
	expect(await selectedIndex(page), "← stops at the first item").toBe(0);
	await press(page, "carousel.next");
	await press(page, "carousel.next");
	await press(page, "carousel.next");
	expect(await selectedIndex(page), "→ stops at the last item").toBe(2);
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	expect(await selectedIndex(page), "↓ leaves the gallery").toBeNull();
};

export const moveWithChords = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await selectItem(page, 0);
	await press(page, "carousel.moveRight");
	await expectDisk(page, readDisk, "move-right");
	expect(await selectedIndex(page), "the moved item stays selected").toBe(1);
	await press(page, "carousel.moveLeft");
	await expectRestored(page, readDisk, before, "⇧⌘← moves it back");
	await press(page, "carousel.moveRight");
	await undoThenRedo(context, "move-right");
};

export const dragInGrid = async (context: ContractContext) => {
	const { page } = context;
	await placed(page);
	const from = (await items(page).nth(0).boundingBox())!;
	const last = (await items(page).nth(2).boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	const y = last.y + last.height / 2;
	await page.mouse.move(last.x + last.width / 2, y, { steps: 6 });
	await page.mouse.move(last.x + last.width - 12, y, { steps: 3 });
	const line = page.locator(".postkit-carousel-marker");
	await expect(line, "a drop line marks the place").toBeVisible();
	const box = (await line.boundingBox())!;
	expect(Math.round(box.width)).toBe(2);
	expect(Math.abs(box.x + 1 - (last.x + last.width))).toBeLessThanOrEqual(1);
	await page.mouse.up();
	await expect(line).toHaveCount(0);
	await undoThenRedo(context, "move-last");
};

export const removeItem = async (context: ContractContext) => {
	const { page, directory, before } = context;
	const toasts = await visibleToastCounts(page);
	await selectItem(page, 0);
	await press(page, "carousel.removeItem");
	await expect(items(page)).toHaveCount(2);
	await undoThenRedo(context, "remove-first");
	expect(await toasts.read(), "no toast").toEqual([0]);
	expect(missingFiles(before, directory), "the files are back").toEqual([]);
};

export const removeLast = async (context: ContractContext) => {
	const { page, readDisk, directory, before } = context;
	for (const left of [2, 1]) {
		await selectItem(page, 0);
		await press(page, "carousel.removeItem");
		await expect(items(page)).toHaveCount(left);
	}
	await waitForSaved(page);
	const one = await readDisk();
	await selectItem(page, 0);
	await press(page, "carousel.removeItem");
	await expect(page.locator(GALLERY), "the last item takes it").toHaveCount(0);
	await expectDisk(page, readDisk, "removed");
	await press(page, "history.undo");
	await expectRestored(page, readDisk, one, "one ⌘Z brings the gallery back");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "removed");
	for (let step = 0; step < 3; step += 1) await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	expect(missingFiles(before, directory), "the files are back").toEqual([]);
};

export const removeBlock = async (context: ContractContext) => {
	const { page, directory, before } = context;
	await selectGallery(page);
	await page.keyboard.press("Backspace");
	await expect(page.locator(GALLERY)).toHaveCount(0);
	await undoThenRedo(context, "removed");
	expect(missingFiles(before, directory), "the files are back").toEqual([]);
};

export const escapeLadder = async ({ page, readDisk }: ContractContext) => {
	await selectItem(page, 1);
	await press(page, "carousel.selectParent");
	expect(await selectionType(page)).toBe("node:gallery");
	await expect(grid(page)).toHaveClass(/is-selected/);
	await press(page, "component.leave");
	expect(await selectionType(page), "the second Esc returns the caret").toBe(
		"text",
	);
	await page.keyboard.type("Z");
	await waitForSaved(page);
	await expect.poll(readDisk).toContain(`Z${AFTER}`);
};

export const typeAfter = async ({ page, readDisk }: ContractContext) => {
	await selectItem(page, 0);
	await press(page, "carousel.selectParent");
	await press(page, "component.typeAfter");
	await expectDisk(page, readDisk, "type-after");
};
