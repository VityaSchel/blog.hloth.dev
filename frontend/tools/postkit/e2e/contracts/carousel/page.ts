import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";

export const CAROUSEL = '.postkit-content > [data-component="Carousel"]';
export const SHEET = "[data-postkit-inspector=sheet]";
export const PANEL = "[data-postkit-inspector]";
export const BEFORE = "Paragraph before the carousel.";
export const AFTER = "Paragraph after the carousel.";

export const strip = (page: Page) => page.locator(CAROUSEL).first();
export const items = (page: Page) => strip(page).locator(":scope > figure");
export const sheet = (page: Page) => page.locator(SHEET);
export const title = (page: Page) => sheet(page).locator("h2").first();
export const row = (page: Page, index: number) =>
	sheet(page).locator(`[data-carousel-row="${index}"] [data-carousel-item]`);

export const selectItem = async (page: Page, index: number) => {
	await strip(page).scrollIntoViewIfNeeded();
	await items(page).nth(index).locator("img").click();
	await expect(items(page).nth(index)).toHaveClass(/is-selected/);
};

export const selectedIndex = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { $from } = selection;
		const json = selection.toJSON() as { type: string };
		return json.type === "node" && $from.parent.type.name === "carousel"
			? $from.index()
			: null;
	});

export const selectionType = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const json = selection.toJSON() as { type: string };
		const node = (selection as { node?: { type: { name: string } } }).node;
		return node ? `${json.type}:${node.type.name}` : json.type;
	});

export const selectCarousel = async (page: Page) => {
	await strip(page).scrollIntoViewIfNeeded();
	await strip(page).click({ position: { x: 8, y: 100 } });
	await expect(strip(page)).toHaveClass(/is-selected/);
};

export const openList = async (page: Page) => {
	await page.locator(".postkit-content > p", { hasText: BEFORE }).click();
	await selectCarousel(page);
	await expect(page.locator("[data-postkit-peek]")).toBeVisible();
	await page.keyboard.press("Enter");
	await expect(sheet(page)).toBeVisible();
	await expect(title(page)).toHaveText(/^Carousel\s*·\s*\d+ items?\s*$/);
	await expect
		.poll(
			() =>
				sheet(page).evaluate((root) => {
					const active = root.ownerDocument.activeElement;
					return (
						active?.matches('[data-carousel-row="0"] [data-carousel-item]') ||
						(root.contains(active) &&
							active?.textContent?.trim() === "Next missing alt")
					);
				}),
			{ message: "row 0, or Next missing alt when an alt is missing (K35)" },
		)
		.toBe(true);
	await settleFrames(page);
};

export const openSettings = async (page: Page) => {
	if ((page.viewportSize()?.width ?? 720) < 1000) return openList(page);
	await selectCarousel(page);
	await expect(
		page.locator(`${PANEL}[data-postkit-inspector=side]`),
	).toBeVisible();
	await settleFrames(page);
};

export const activeLabel = (page: Page) =>
	page.evaluate(
		() => document.activeElement?.getAttribute("aria-label") ?? null,
	);

export const settledFocus = async (page: Page) => {
	await expect
		.poll(() =>
			page.evaluate(() =>
				Boolean(document.activeElement?.closest("[data-postkit-inspector]")),
			),
		)
		.toBe(true);
	await settleFrames(page);
};

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `carousel.${name}.mdx`), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk bytes equal carousel.${name}.mdx` })
		.toBe(await expectedFile(name));
};

export const expectRestored = async (
	page: Page,
	readDisk: () => Promise<string>,
	before: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: "⌘Z restores the fixture bytes" })
		.toBe(before);
};
