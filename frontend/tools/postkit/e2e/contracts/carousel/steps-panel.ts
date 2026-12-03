import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import {
	expectNoReflow,
	expectPeekOnly,
	focusState,
	peekBar,
} from "../../helpers/inspector";
import { ACCEPT_TOKENS, expectPicker, pickerFrom } from "../upload-multi/page";
import {
	activeLabel,
	expectDisk,
	expectRestored,
	items,
	openList,
	row,
	selectCarousel,
	settledFocus,
	sheet,
	strip,
	title,
} from "./page";

const ALT = "#postkit-field-alt";

export const peekThenSheet = async ({ page }: ContractContext) => {
	await selectCarousel(page);
	await expectPeekOnly(page, /^Carousel\s*·\s*2 items\s*$/);
	await expectNoReflow(page, async () => {
		await page.keyboard.press("Enter");
		await expect(sheet(page)).toBeVisible();
	});
	await expect(title(page)).toHaveText(/^Carousel\s*·\s*2 items\s*$/);
	await expect(sheet(page).locator("[data-carousel-count]")).toHaveText(
		"2 items",
	);
	await page.keyboard.press("Escape");
	await expect(sheet(page)).toHaveCount(0);
	await expect(peekBar(page)).toBeVisible();
};

export const addOpensMultiplePicker = async ({ page }: ContractContext) => {
	await openList(page);
	const picker = await pickerFrom(page, () =>
		sheet(page).getByRole("button", { name: "Add images or videos…" }).click(),
	);
	await expectPicker(picker, ACCEPT_TOKENS.media);
};

export const gridKeys = async ({ page, readDisk, before }: ContractContext) => {
	await openList(page);
	const stops = await sheet(page)
		.locator("[data-carousel-grid] [tabindex='0']")
		.count();
	expect(stops, "the grid is one Tab stop").toBe(1);
	await page.keyboard.press("ArrowDown");
	await expect(row(page, 1)).toBeFocused();
	await page.keyboard.press("ArrowUp");
	await expect(row(page, 0)).toBeFocused();
	await press(page, "carousel.rowMenu");
	const menu = page.getByRole("menu");
	await expect(menu).toBeVisible();
	await expect(menu.getByRole("menuitem", { name: /Move up/ })).toBeDisabled();
	await page.keyboard.press("Escape");
	await expect(menu).toHaveCount(0);
	await row(page, 0).focus();
	await press(page, "carousel.rowDown");
	await expectDisk(page, readDisk, "move-right");
	expect(await activeLabel(page)).toMatch(/item 2 of 2/);
	await press(page, "carousel.rowUp");
	await waitForSaved(page);
	await expect.poll(readDisk, { message: "⇧⌘↑ moves it back" }).toBe(before);
	await page.keyboard.press("ArrowDown");
	await press(page, "carousel.rowRemove");
	await expectDisk(page, readDisk, "remove-second");
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
};

export const dragShowsDropLine = async ({ page }: ContractContext) => {
	await openList(page);
	const grip = sheet(page).locator(
		'[data-carousel-row="1"] [data-carousel-grip]',
	);
	const target = sheet(page).locator('[data-carousel-row="0"]');
	const from = (await grip.boundingBox())!;
	const to = (await target.boundingBox())!;
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(to.x + 40, to.y + 12, { steps: 6 });
	await page.mouse.move(to.x + 40, to.y + 4, { steps: 3 });
	const line = sheet(page).locator("[data-carousel-drop-line]");
	await expect(line, "a 2-px line marks the gap").toBeVisible();
	const box = (await line.boundingBox())!;
	expect(Math.round(box.height)).toBe(2);
	expect(Math.abs(box.y - to.y)).toBeLessThanOrEqual(2);
	await page.mouse.up();
};

export const itemView = async ({ page, readDisk, before }: ContractContext) => {
	await openList(page);
	await page.keyboard.press("Enter");
	await expect(title(page)).toHaveText(/Item 1 of 2/);
	await settledFocus(page);
	await sheet(page).locator(ALT).click();
	await press(page, "carousel.itemNext");
	await expect(title(page)).toHaveText(/Item 2 of 2/);
	await expect(
		sheet(page).locator(ALT),
		"⌥⌘↓ keeps focus in Alt",
	).toBeFocused();
	await press(page, "carousel.itemPrev");
	await expect(title(page)).toHaveText(/Item 1 of 2/);
	await expect(sheet(page).locator(ALT)).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("A cat");
	await press(page, "carousel.nextAlt");
	await expect(title(page)).toHaveText(/Item 2 of 2/);
	await expect(
		sheet(page).locator(ALT),
		"⌘↵ moves to the next Alt",
	).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("A dog");
	await press(page, "carousel.nextAlt");
	await expect(title(page), "⌘↵ on the last item stays").toHaveText(
		/Item 2 of 2/,
	);
	await expectDisk(page, readDisk, "alts");
	await page.keyboard.press("Escape");
	await expect(title(page)).toHaveText(/^Carousel/);
	await expect.poll(() => activeLabel(page)).toMatch(/item 2 of 2/);
	await page.keyboard.press("Escape");
	await expect(sheet(page)).toHaveCount(0);
	await expect(peekBar(page)).toBeVisible();
	expect((await focusState(page)).inEditor).toBe(true);
	await press(page, "history.undo");
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
};

export const slowAltIsOneStep = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await page.locator(".postkit-content > p").first().click();
	await page.keyboard.type("Q");
	await waitForSaved(page);
	const edited = await readDisk();
	await openList(page);
	await page.keyboard.press("Enter");
	await settledFocus(page);
	await sheet(page).locator(ALT).click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("Slow alt", { delay: 350 });
	await page.keyboard.press("Escape");
	await waitForSaved(page);
	expect(await readDisk()).toContain('alt="Slow alt"');
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await expect
		.poll(readDisk, { message: "one ⌘Z undoes the alt" })
		.toBe(edited);
	expect(edited).not.toBe(before);
};

export const moveOut = async ({ page, readDisk }: ContractContext) => {
	await openList(page);
	await row(page, 0).click();
	await expect(title(page)).toHaveText(/Item 1 of 2/);
	await sheet(page)
		.getByRole("button", { name: "Move out of carousel" })
		.click();
	await expectDisk(page, readDisk, "move-out");
	await expect(items(page)).toHaveCount(1);
	await settleFrames(page);
	await expect(strip(page)).toBeVisible();
};
