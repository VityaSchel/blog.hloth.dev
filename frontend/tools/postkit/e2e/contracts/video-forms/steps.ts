import { expect, type Page } from "@playwright/test";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { settleFrames } from "../../helpers/editor";
import { closeMenus } from "../../helpers/real-post";
import { collectErrors } from "../../helpers/contract-page";
import {
	BETWEEN,
	BLOCK_MENU,
	blockMenu,
	displayAs,
	expectDisk,
	expectRows,
	expectSource,
	focusEditor,
	formRow,
	IMAGE_ROWS,
	image,
	mixed,
	oneVideo,
	openVariant,
	openVideoSettings,
	PANEL,
	selected,
	turnInto,
	twoVideos,
	video,
	VIDEO_ROWS,
} from "./page";

const checked = (page: Page) =>
	page.locator(`${BLOCK_MENU} [data-action="block.form"]`);

const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
) => {
	await focusEditor(page);
	await press(page, "history.undo");
	await expectSource(page, readDisk, source, message);
};

export const menuWrapsInGallery = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const errors = collectErrors(page);
	const source = await openVariant(context);
	const menu = await blockMenu(page, video(page));
	await expect(checked(page)).toHaveAccessibleName("Turn into Regular video");
	const submenu = await turnInto(page, menu);
	await expectRows(submenu, VIDEO_ROWS);
	await expect(formRow(submenu, "Regular video")).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await formRow(submenu, "Gallery").click();
	await expect(video(page), "no standalone video is left").toHaveCount(0);
	await expect
		.poll(() => selected(page), { message: "the video stays selected" })
		.toEqual({ node: "video", parent: "gallery" });
	await expectDisk(page, readDisk, "gallery");
	await undoTo(context, source, "one ⌘Z restores the bytes");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "gallery");
	expect(errors, "console errors and page errors").toEqual([]);
};

export const settingsWrapInCarousel = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	const dialog = await openVideoSettings(page);
	const radios = displayAs(dialog).getByRole("radio");
	await expect(radios).toHaveCount(VIDEO_ROWS.length);
	for (const [index, label] of VIDEO_ROWS.entries())
		await expect(radios.nth(index)).toHaveAccessibleName(label);
	await expect(radios.nth(0)).toHaveAttribute("aria-checked", "true");
	await radios.nth(1).click();
	await expectDisk(page, readDisk, "carousel");
	await expect
		.poll(() => selected(page), { message: "the settings follow the video" })
		.toEqual({ node: "video", parent: "carousel" });
	await page.keyboard.press("Escape");
	await undoTo(context, source, "one ⌘Z restores the bytes");
	await expect(video(page)).toBeVisible();
};

export const keyboardUnwraps = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	await context.caretAt(BETWEEN);
	await page.keyboard.press("Escape");
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	await page.keyboard.press("ControlOrMeta+/");
	const menu = page.locator(BLOCK_MENU);
	await expect(menu, "⌘/ opens Block actions").toBeVisible();
	await expect(checked(page)).toHaveAccessibleName("Turn into Gallery");
	const submenu = await turnInto(page, menu);
	await expectRows(submenu, VIDEO_ROWS);
	await expect(formRow(submenu, "Regular video")).not.toHaveAttribute(
		"aria-disabled",
		"true",
	);
	await formRow(submenu, "Regular video").click();
	await expectDisk(page, readDisk, "unwrapped");
	await expect
		.poll(() => selected(page))
		.toEqual({ node: "video", parent: "doc" });
	await undoTo(context, source, "one ⌘Z puts the gallery back");
};

export const albumSwitches = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	const menu = await blockMenu(page, oneVideo(page));
	await menu.getByRole("menuitem", { name: "Settings" }).click();
	const panel = page.locator(PANEL);
	const segment = (label: string) =>
		panel.getByRole("radio", { name: label, exact: true });
	await expect(segment("Gallery")).toBeChecked();
	await segment("Carousel").click();
	await expectDisk(page, readDisk, "album-carousel");
	await expect(segment("Carousel")).toBeChecked();
	await segment("Gallery").click();
	await expectSource(page, readDisk, source, "Gallery again is the bytes");
	await page.keyboard.press("Escape");
	await focusEditor(page);
	await press(page, "history.undo");
	await expectDisk(page, readDisk, "album-carousel");
	await press(page, "history.undo");
	await expectSource(page, readDisk, source, "two ⌘Z restore the bytes");
};

const expectReason = async (
	page: Page,
	block: Parameters<typeof blockMenu>[1],
	rows: string[],
	label: string,
	reason: string,
) => {
	const submenu = await turnInto(page, await blockMenu(page, block));
	await expectRows(submenu, rows);
	const row = formRow(submenu, label);
	await expect(row).toHaveAttribute("aria-disabled", "true");
	await expect(row).toHaveAccessibleDescription(reason);
	await row.click({ force: true });
	await settleFrames(page);
	await closeMenus(page);
};

export const severalKeepReasons = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	await expectReason(
		page,
		mixed(page),
		IMAGE_ROWS,
		"Regular image",
		"A regular image holds one image; this carousel has 2 items",
	);
	await expectReason(
		page,
		twoVideos(page),
		VIDEO_ROWS,
		"Regular video",
		"A regular video holds one video; this gallery has 2 items",
	);
	await expectSource(page, readDisk, source, "a disabled row writes nothing");
};

export const imageAsBefore = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const submenu = await turnInto(page, await blockMenu(page, image(page)));
	await expectRows(submenu, IMAGE_ROWS);
	await expect(formRow(submenu, "Regular image")).toHaveAttribute(
		"aria-checked",
		"true",
	);
	await closeMenus(page);
	await expectSource(page, readDisk, before, "nothing was written");
};
