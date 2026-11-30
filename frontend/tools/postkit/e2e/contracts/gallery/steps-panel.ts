import { expect, type Page } from "@playwright/test";
import type { ContractAction, ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { expectInvariants } from "../../helpers/invariants";
import { expectPeekOnly, peekBar } from "../../helpers/inspector";
import { ACCEPT_TOKENS, expectPicker, pickerFrom } from "../upload-multi/page";
import {
	activeLabel,
	COUNT,
	expectDisk,
	focusEditor,
	openSettings,
	PANEL,
	row,
	selectGallery,
	sheet,
	title,
} from "./page";
import { undoThenRedo } from "./undo";

const ALT = "#postkit-field-alt";

export const ROW_ACTIONS: ContractAction[] = [
	{
		name: "⌫ on the second row removes that item",
		run: async (page) => {
			await row(page, 1).focus();
			await press(page, "carousel.rowRemove");
		},
		bytes: "gallery.remove-second.mdx",
		range: ["import galleryTwo", "Second picture"],
	},
	{
		name: "⇧⌘↓ on the first row moves it down",
		run: async (page) => {
			await row(page, 0).focus();
			await press(page, "carousel.rowDown");
		},
		bytes: "gallery.move-right.mdx",
		range: ["First picture"],
	},
];

export const peekThenSheet = async ({ page }: ContractContext) => {
	await selectGallery(page);
	await expectPeekOnly(page, COUNT);
	await page.keyboard.press("Enter");
	await expect(sheet(page)).toBeVisible();
	await expect(title(page)).toHaveText(COUNT);
	await expect(sheet(page).locator("[data-carousel-count]")).toHaveText(
		"3 items",
	);
	await expect(
		sheet(page).getByRole("grid", { name: "Gallery items" }),
	).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(sheet(page)).toHaveCount(0);
	await expect(peekBar(page)).toBeVisible();
};

export const addOpensMultiplePicker = async ({ page }: ContractContext) => {
	await openSettings(page);
	const picker = await pickerFrom(page, () =>
		sheet(page).getByRole("button", { name: "Add images or videos…" }).click(),
	);
	await expectPicker(picker, ACCEPT_TOKENS.media);
};

export const gridKeys = async (context: ContractContext) => {
	const { page } = context;
	await openSettings(page);
	await row(page, 0).focus();
	await press(page, "carousel.rowMenu");
	const menu = page.getByRole("menu");
	await expect(menu.getByRole("menuitem", { name: /Move up/ })).toBeDisabled();
	await page.keyboard.press("Escape");
	await expect(menu).toHaveCount(0);
	await row(page, 0).focus();
	await press(page, "carousel.rowDown");
	await undoThenRedo(context, "move-right");
};

const thumbnails = (page: Page) =>
	page
		.locator(PANEL)
		.locator("[data-carousel-item] > span:first-child")
		.evaluateAll((tiles) =>
			tiles
				.map((tile) => getComputedStyle(tile).backgroundImage)
				.filter((image) => image.startsWith("url(")),
		);

export const rowsShowTheirPictures = async ({ page }: ContractContext) => {
	await openSettings(page);
	await expect.poll(async () => (await thumbnails(page)).length).toBe(3);
	const sources = await thumbnails(page);
	expect(new Set(sources).size, "each row shows its own picture").toBe(3);
};

export const itemView = async (context: ContractContext) => {
	const { page, readDisk } = context;
	await openSettings(page);
	await row(page, 0).click();
	await expect(title(page)).toHaveText(/Item 1 of 3/);
	await sheet(page).locator(ALT).click();
	await press(page, "carousel.itemNext");
	await expect(title(page)).toHaveText(/Item 2 of 3/);
	await press(page, "carousel.itemPrev");
	await expect(title(page)).toHaveText(/Item 1 of 3/);
	await expect(sheet(page).locator(ALT)).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("A cat");
	await page.keyboard.press("Escape");
	await expect(title(page)).toHaveText(COUNT);
	await expect.poll(() => activeLabel(page)).toMatch(/item 1 of 3/);
	await expectDisk(page, readDisk, "alt");
	await page.keyboard.press("Escape");
	await expect(sheet(page)).toHaveCount(0);
	await undoThenRedo(context, "alt");
};

export const itemButtonsNameTheGallery = async (context: ContractContext) => {
	const { page } = context;
	await openSettings(page);
	await row(page, 0).click();
	await expect(title(page)).toHaveText(/Item 1 of 3/);
	const panel = page.locator(PANEL);
	await expect(
		panel.getByRole("button", { name: "Gallery", exact: true }),
	).toBeVisible();
	await expect(
		panel.getByRole("button", { name: "Remove from gallery" }),
	).toBeVisible();
	await panel.getByRole("button", { name: "Move out of gallery" }).click();
	await undoThenRedo(context, "move-out");
};

export const editCaption = async (context: ContractContext) => {
	const { page } = context;
	await openSettings(page);
	const caption = sheet(page).locator("#postkit-field-caption");
	await caption.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("Three cats");
	await page.keyboard.press("Escape");
	await waitForSaved(page);
	await undoThenRedo(context, "caption");
};

export const sheetGeometry = async ({ page, spec }: ContractContext) => {
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await settleFrames(page);
		await openSettings(page);
		const form = await page
			.locator(PANEL)
			.getAttribute("data-postkit-inspector");
		await expectInvariants(
			page,
			[PANEL],
			`gallery ${form} at ${width}`,
			spec.waive,
		);
		await focusEditor(page);
		await page.keyboard.press("Escape");
		await page.locator(".postkit-content > p").first().click();
	}
};
