import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import {
	CAROUSEL,
	expectDisk,
	expectRestored,
	openList,
	sheet,
	title,
} from "./page";

const GALLERY = '.postkit-content > [data-component="Gallery"]';
const WRITTEN = "Two [slides](https://example.org)";
const SHOWN = "Two slides";

const caption = (page: Page) => page.locator(`${CAROUSEL} > figcaption`);
const segment = (page: Page, label: string) =>
	sheet(page).getByRole("radio", { name: label, exact: true });
const focusEditor = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.focus());

const writeCaption = async (page: Page, readDisk: () => Promise<string>) => {
	await openList(page);
	await sheet(page).locator("#postkit-field-caption").click();
	await page.keyboard.type(WRITTEN);
	await expectDisk(page, readDisk, "caption");
	await expect(caption(page), "the caption shows under the strip").toHaveText(
		SHOWN,
	);
	await expect(caption(page).locator("a")).toHaveAttribute(
		"data-href",
		"https://example.org",
	);
};

export const editCaption = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await writeCaption(page, readDisk);
	await focusEditor(page);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	await expect(caption(page)).toHaveCount(0);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "caption");
	await expect(caption(page)).toHaveText(SHOWN);
};

export const switchKeepsCaption = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await writeCaption(page, readDisk);
	await expect(
		sheet(page).locator("#postkit-field-display-as-note"),
	).toHaveText("A strip that scrolls sideways.");
	await segment(page, "Gallery").click();
	await expect(title(page)).toHaveText(/^Gallery\s*·\s*2 items\s*$/);
	await expectDisk(page, readDisk, "caption-gallery");
	await expect(page.locator(`${GALLERY} .gallery-caption`)).toHaveText(SHOWN);
	await segment(page, "Carousel").click();
	await expectDisk(page, readDisk, "caption");
	await expect(caption(page)).toHaveText(SHOWN);
	await focusEditor(page);
	await press(page, "history.undo");
	await expectDisk(page, readDisk, "caption-gallery");
	await press(page, "history.undo");
	await expectDisk(page, readDisk, "caption");
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "caption");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "caption-gallery");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "caption");
	await expect(caption(page)).toHaveText(SHOWN);
};
