import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames } from "../../helpers/editor";
import {
	CAROUSEL,
	COUNT,
	expectDisk,
	expectRestored,
	focusEditor,
	GALLERY,
	openSettings,
	PANEL,
	selectionType,
	title,
} from "./page";

const segment = (page: Page, label: string) =>
	page.locator(PANEL).getByRole("radio", { name: label, exact: true });

const note = (page: Page) => page.locator("#postkit-field-display-as-note");

const pressed = async (page: Page, label: string) =>
	expect(segment(page, label)).toBeChecked();

export const switchBothWays = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await openSettings(page);
	await pressed(page, "Gallery");
	await expect(note(page), "no caption warning: both keep it").toHaveText(
		"Every item at once, in a grid.",
	);
	await segment(page, "Gallery").click();
	await settleFrames(page);
	expect(await readDisk(), "the pressed segment changes nothing").toBe(before);
	await segment(page, "Carousel").click();
	await expect(page.locator(CAROUSEL)).toHaveCount(1);
	await expect(page.locator(GALLERY)).toHaveCount(0);
	await expect(title(page)).toHaveText(/^Carousel\s*·\s*3 items\s*$/);
	await pressed(page, "Carousel");
	expect(await selectionType(page)).toBe("node:carousel");
	await expectDisk(page, readDisk, "carousel");
	await expect(page.locator(`${CAROUSEL} > figcaption`)).toHaveText(
		"Three pictures",
	);
	await segment(page, "Gallery").click();
	await expect(page.locator(GALLERY)).toHaveCount(1);
	await expect(title(page)).toHaveText(COUNT);
	await expectRestored(page, readDisk, before, "back to the fixture bytes");
	await focusEditor(page);
	await press(page, "history.undo");
	await expectDisk(page, readDisk, "carousel");
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "carousel");
	await press(page, "history.redo");
	await expectRestored(
		page,
		readDisk,
		before,
		"redo lands on the fixture bytes",
	);
};

export const switchByKeyboard = async ({ page, readDisk }: ContractContext) => {
	await openSettings(page);
	await segment(page, "Gallery").focus();
	await page.keyboard.press("ArrowLeft");
	await expect(segment(page, "Carousel")).toBeFocused();
	await page.keyboard.press("Enter");
	await expectDisk(page, readDisk, "carousel");
	await expect(
		segment(page, "Carousel"),
		"focus stays on the switch in the new settings",
	).toBeFocused();
};
