import { expect, type Locator, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames } from "../../helpers/editor";
import { focusState, peekBar } from "../../helpers/inspector";
import {
	AFTER,
	BEFORE,
	caretPlace,
	cell,
	expectCaretInCaption,
	expectDisk,
	expectSource,
	image,
	loose,
	menu,
	openOnPicture,
	openVariant,
	PANEL,
	panelButton,
	paragraph,
	picture,
	rightClick,
	row,
	select,
} from "./page";

const CAPTION = "Caption";

const focusEditor = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.focus());

const expectDrawn = async (page: Page, index: number, text: string) => {
	const figure = picture(page, index);
	const caption = figure.locator(":scope > figcaption");
	await expect(caption, "the caption is the picture's figcaption").toHaveText(
		text,
	);
	const shot = (await figure.locator("img").first().boundingBox())!;
	const line = (await caption.boundingBox())!;
	expect(line.y, "the caption sits under the picture").toBeGreaterThanOrEqual(
		shot.y + shot.height - 1,
	);
};

export const addAndType = async (page: Page, surface: Locator) => {
	await surface.getByRole("menuitem", { name: "Add caption" }).click();
	await expectCaretInCaption(page);
	await page.keyboard.type(CAPTION);
	await expectDrawn(page, 0, CAPTION);
};

const openSheet = async (page: Page, target: Locator, hit: Locator) => {
	await select(page, target, hit);
	await expect(peekBar(page).or(page.locator(PANEL))).toBeVisible();
	if (!(await focusState(page)).inPanel) await page.keyboard.press("Enter");
	await expect(page.locator(PANEL)).toBeVisible();
	await settleFrames(page);
};

export const hotkeyOffersRow = async ({ page, readDisk }: ContractContext) => {
	await select(page, picture(page, 0), image(page, 0));
	await page.keyboard.press("ControlOrMeta+/");
	await expect(menu(page), "⌘/ opens Block actions").toBeVisible();
	await expect(row(page)).toBeVisible();
	await addAndType(page, menu(page));
	await expectDisk(page, readDisk, "typed");
	await expect(picture(page, 1).locator("figcaption p")).toHaveCount(0);
};

export const emptyKeepsBytes = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await openOnPicture(page);
	await row(page).click();
	await expectCaretInCaption(page);
	await paragraph(page, AFTER).click();
	await expectSource(page, readDisk, before, "an empty caption writes nothing");
	await openOnPicture(page);
	await row(page).click();
	await expectCaretInCaption(page);
	await page.keyboard.type(CAPTION);
	await expectDisk(page, readDisk, "typed");
};

export const undoAndRedo = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await openOnPicture(page);
	await addAndType(page, menu(page));
	await expectDisk(page, readDisk, "typed");
	await press(page, "history.undo");
	await expectSource(page, readDisk, before, "one ⌘Z restores the bytes");
	await expect(picture(page, 0).locator("figcaption p")).toHaveCount(0);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "typed");
	await expectDrawn(page, 0, CAPTION);
};

export const enterLeavesCarousel = async ({
	page,
	readDisk,
}: ContractContext) => {
	await openOnPicture(page);
	await addAndType(page, menu(page));
	await page.keyboard.press("Enter");
	await expect
		.poll(() => caretPlace(page), { message: "↵ leaves the carousel" })
		.toMatchObject({ empty: true, line: "paragraph", text: "", owner: null });
	const previous = await page.evaluate(() => {
		const { $from } = window.__postkit!.view.state.selection;
		return $from.node(0).child($from.index(0) - 1).type.name;
	});
	expect(previous, "the new line follows the carousel").toBe("carousel");
	await page.keyboard.type("Next line.");
	await expectDisk(page, readDisk, "enter");
};

export const panelAddsCaption = async ({ page, readDisk }: ContractContext) => {
	await openSheet(page, picture(page, 0), image(page, 0));
	await panelButton(page).click();
	await expect(page.locator(PANEL), "the settings close").toBeHidden();
	await expectCaretInCaption(page);
	await page.keyboard.type(CAPTION);
	await expectDisk(page, readDisk, "typed");
	await expectDrawn(page, 0, CAPTION);
	await openSheet(page, picture(page, 0), image(page, 0));
	await expect(panelButton(page), "a captioned picture").toHaveCount(0);
	await page.keyboard.press("Escape");
	await openSheet(page, picture(page, 1), image(page, 1));
	await expect(panelButton(page), "the captionless one").toBeVisible();
};

export const galleryHasNoRow = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const source = await openVariant(page, before);
	await rightClick(page, cell(page, 0));
	await expect(row(page), "no row on a gallery picture").toHaveCount(0);
	await page.keyboard.press("Escape");
	await select(page, cell(page, 1));
	await page.keyboard.press("ControlOrMeta+/");
	await expect(menu(page)).toBeVisible();
	await expect(row(page), "nor through ⌘/").toHaveCount(0);
	await page.keyboard.press("Escape");
	await openSheet(page, cell(page, 0), cell(page, 0));
	await expect(panelButton(page), "nor in its settings").toHaveCount(0);
	await page.keyboard.press("Escape");
	await paragraph(page, BEFORE).click();
	await expectSource(page, readDisk, source, "nothing was written");
};

export const standaloneAsBefore = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const source = await openVariant(page, before);
	await rightClick(page, loose(page));
	await row(page).click();
	await expect
		.poll(() => caretPlace(page))
		.toMatchObject({ line: "paragraph", owner: "image", album: null });
	await page.keyboard.type("Alone caption");
	await expectDisk(page, readDisk, "standalone");
	await focusEditor(page);
	await press(page, "history.undo");
	await expectSource(page, readDisk, source, "one ⌘Z restores the bytes");
};
