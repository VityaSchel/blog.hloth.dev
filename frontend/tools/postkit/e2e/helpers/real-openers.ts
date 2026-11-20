import { expect, type Locator, type Page } from "@playwright/test";
import { blockHandle, settleFrames, syncSelection, toolbar } from "./editor";
import {
	caretAtParagraphEnd,
	hoverText,
	realSource,
	writeRealPost,
	openRealPost,
} from "./real-post";
import { wordPoint } from "./components";
import {
	escape,
	openDialog,
	openSubmenu,
	openToolbarMenu,
	showSlowSave,
} from "./surfaces";
import { openSettings } from "./inspector";
import { openListbox } from "./listbox";

export const ANCHOR = "Itatur? Quiatae";
export const OPAQUE = "{/* postkit-geometry-probe */}";
export const DISK_EDIT = "Edited on disk by the e2e suite.";

export const openOpaquePost = async (page: Page) => {
	await writeRealPost(`${await realSource()}\n${OPAQUE}\n`);
	await openRealPost(page);
};

export const anchorParagraph = (page: Page) =>
	page.locator(".postkit-content p", { hasText: ANCHOR }).first();

export const selectAnchorWord = async (page: Page) => {
	await anchorParagraph(page).scrollIntoViewIfNeeded();
	const word = await wordPoint(anchorParagraph(page), "Itatur");
	await page.mouse.dblclick(word!.x, word!.y);
	await syncSelection(page);
	await expect(toolbar(page)).toBeVisible();
	return toolbar(page);
};

export const collapse = async (page: Page) => {
	await page.keyboard.press("Escape");
	await page.keyboard.press("ArrowRight");
	await settleFrames(page);
};

export const toolbarSurface = async (
	page: Page,
	button: string,
	role: "menu" | "dialog",
) => {
	await selectAnchorWord(page);
	return openToolbarMenu(page, button, role);
};

export const handleMenu = async (page: Page) => {
	await hoverText(page, ANCHOR);
	await page.getByRole("button", { name: "Block actions" }).click();
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	return menu;
};

export const palette = async (page: Page) => {
	await hoverText(page, ANCHOR);
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Insert below" }).click();
	const dialog = page.getByRole("dialog", { name: "Insert" });
	await expect(dialog).toBeVisible();
	return dialog;
};

const callout = (page: Page) =>
	page.locator('.postkit-content [data-component="Callout"]').first();

export const calloutSettings = async (page: Page) => {
	await callout(page).scrollIntoViewIfNeeded();
	return openSettings(
		page,
		callout(page).locator("> span").first(),
		"Callout settings",
	);
};

export const escapeAll = async (page: Page, surface: Locator) => {
	for (let attempt = 0; attempt < 3 && (await surface.count()); attempt += 1)
		await page.keyboard.press("Escape");
	await expect(surface).toHaveCount(0);
	await page.mouse.move(0, 0);
};

export const imageInspector = async (page: Page) => {
	const figure = page
		.locator('.postkit-content figure[data-component="Image"]')
		.first();
	await figure.scrollIntoViewIfNeeded();
	const picture = figure.locator(".img-container");
	await expect(picture).toBeVisible({ timeout: 15_000 });
	return openSettings(page, picture, "Image settings");
};

export const handleSubmenu = async (page: Page) => {
	await handleMenu(page);
	return openSubmenu(page);
};

export const paletteEmoji = async (page: Page) => {
	const dialog = await palette(page);
	await dialog.getByRole("option", { name: /Emoji/ }).first().click();
	await expect(dialog.getByPlaceholder("Filter emoji…")).toBeVisible();
	return dialog;
};

export const inspectorEmoji = async (page: Page) => {
	const dialog = await calloutSettings(page);
	await dialog.getByRole("button", { name: "Emoji" }).click();
	const chooser = page.getByRole("dialog", { name: "Choose emoji" });
	await expect(chooser).toBeVisible();
	return chooser;
};

export const footnoteInspector = async (page: Page) => {
	const reference = page
		.locator(".postkit-content sup[data-postkit-footnote] a")
		.first();
	await reference.scrollIntoViewIfNeeded();
	return openDialog(page, reference, "Footnote settings");
};

export const codeLanguage = async (page: Page) => {
	const code = page.locator(".postkit-content .postkit-code").first();
	await code.scrollIntoViewIfNeeded();
	await code.hover();
	return openListbox(
		page,
		code.getByRole("combobox", { name: "Code block language" }),
	);
};

export const sourceDialog = async (page: Page) => {
	const opaque = page.locator(".postkit-content .postkit-opaque").first();
	const pos = await opaque.evaluate((element) =>
		window.__postkit!.view.posAtDOM(element, 0),
	);
	await expect(async () => {
		await opaque.evaluate((element) =>
			element.scrollIntoView({ block: "center", behavior: "instant" }),
		);
		await settleFrames(page);
		const box = (await opaque.boundingBox())!;
		await page.mouse.move(box.x + 60, box.y + box.height / 2);
		await expect(blockHandle(page)).toHaveAttribute(
			"data-postkit-handle",
			String(pos),
			{ timeout: 1000 },
		);
	}).toPass({ timeout: 15_000 });
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Edit source" }).click();
	const dialog = page.getByRole("dialog", { name: "Block source" });
	await expect(dialog).toBeVisible();
	return dialog;
};

export const handleSurface = async (page: Page) => {
	await hoverText(page, ANCHOR);
	return blockHandle(page);
};

export const slowStatus = (page: Page) =>
	showSlowSave(page, (target) => caretAtParagraphEnd(target, ANCHOR));

export const conflictDialog = async (page: Page) => {
	await page.route("**/_editor/save", (route) => route.abort());
	await caretAtParagraphEnd(page, ANCHOR);
	await page.keyboard.type(" pending");
	await writeRealPost(`${await realSource()}\n${DISK_EDIT}\n`);
	const dialog = page.getByRole("alertdialog", {
		name: "File changed on disk",
	});
	await expect(dialog).toBeVisible({ timeout: 15_000 });
	return dialog;
};

export const closeToolbarSurface = async (page: Page, surface: Locator) => {
	await escape(page, surface);
	await collapse(page);
};
