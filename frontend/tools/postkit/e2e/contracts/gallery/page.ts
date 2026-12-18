import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";

export const GALLERY = '.postkit-content > [data-component="Gallery"]';
export const CAROUSEL = '.postkit-content > [data-component="Carousel"]';
export const PANEL = "[data-postkit-inspector]";
export const BEFORE = "Paragraph before the gallery.";
export const AFTER = "Paragraph after the gallery.";
export const COUNT = /^Gallery\s*·\s*3 items\s*$/;

const ITEM = ":scope > [data-postkit-slot] > [data-component]";
const PADDING = { x: 40, y: 5 };

export const grid = (page: Page) => page.locator(GALLERY).last();
export const items = (page: Page) => grid(page).locator(ITEM);
export const sheet = (page: Page) =>
	page.locator("[data-postkit-inspector=sheet]");
export const title = (page: Page) => page.locator(PANEL).locator("h2").first();
export const row = (page: Page, index: number) =>
	page
		.locator(PANEL)
		.locator(`[data-carousel-row="${index}"] [data-carousel-item]`);

export const placed = async (page: Page, count = 3) => {
	await grid(page).scrollIntoViewIfNeeded();
	await expect(grid(page).locator("[data-postkit-cell]")).toHaveCount(count);
	await settleFrames(page);
};

export const selectItem = async (page: Page, index: number) => {
	await grid(page).scrollIntoViewIfNeeded();
	await items(page).nth(index).click();
	await expect(items(page).nth(index)).toHaveClass(/is-selected/);
};

export const selectGallery = async (page: Page) => {
	await grid(page).scrollIntoViewIfNeeded();
	await grid(page).click({ position: PADDING });
	await expect(grid(page)).toHaveClass(/is-selected/);
};

export const selectedIndex = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { $from } = selection;
		const { type } = selection.toJSON() as { type: string };
		return type === "node" && $from.parent.type.name === "gallery"
			? $from.index()
			: null;
	});

export const selectionType = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { type } = selection.toJSON() as { type: string };
		const node = (selection as { node?: { type: { name: string } } }).node;
		return node ? `${type}:${node.type.name}` : type;
	});

export const openSettings = async (page: Page) => {
	await page.locator(".postkit-content > p", { hasText: BEFORE }).click();
	await selectGallery(page);
	if ((page.viewportSize()?.width ?? 720) < 1000) {
		await expect(page.locator("[data-postkit-peek]")).toBeVisible();
		await page.keyboard.press("Enter");
		await expect(sheet(page)).toBeVisible();
		await expect(row(page, 0), "↵ opens on the first row").toBeFocused();
	}
	await expect(title(page)).toHaveText(COUNT);
	await settleFrames(page);
};

export const activeLabel = (page: Page) =>
	page.evaluate(
		() => document.activeElement?.getAttribute("aria-label") ?? null,
	);

export const focusEditor = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.focus());

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `gallery.${name}.mdx`), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk bytes equal gallery.${name}.mdx` })
		.toBe(await expectedFile(name));
};

export const expectRestored = async (
	page: Page,
	readDisk: () => Promise<string>,
	before: string,
	message = "⌘Z restores the fixture bytes",
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(before);
};
