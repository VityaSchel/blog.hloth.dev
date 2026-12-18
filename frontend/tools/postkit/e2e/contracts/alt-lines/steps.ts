import { expect, type Locator } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import {
	altField,
	CAPTION,
	caption,
	closePanel,
	expectCaption,
	expectDisk,
	expectedFile,
	openPictureSettings,
	openVariant,
	picture,
	reveal,
	undoTo,
	type Which,
} from "./page";
import { INLINE_ALT, LAYOUT_ALT, PLAIN_ALT } from "./variant";

const caretToEnd = (field: Locator) =>
	field.evaluate((node: HTMLTextAreaElement) =>
		node.setSelectionRange(node.value.length, node.value.length),
	);

const focused = (field: Locator) =>
	field.evaluate((node) => node === document.activeElement);

export const captionTyped = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const errors = collectErrors(page);
	const source = await openVariant(context);
	const dialog = await openPictureSettings(page, "plain");
	await dialog.getByRole("switch", { name: CAPTION }).click();
	await expectDisk(page, readDisk, "caption");
	const field = altField(dialog);
	await field.click();
	await page.keyboard.press("ControlOrMeta+A");
	await page.keyboard.type("First line");
	await page.keyboard.press("Enter");
	await page.keyboard.type("Second line");
	await expect(field, "↵ puts a line break in the field").toHaveValue(
		"First line\nSecond line",
	);
	expect(await focused(field), "↵ keeps the caret in the field").toBe(true);
	await page.keyboard.press("Tab");
	await expectDisk(page, readDisk, "typed");
	await expectCaption(picture(page, "plain"), "First line\nSecond line", 2);
	await closePanel(page);
	await undoTo(
		context,
		await expectedFile("caption"),
		"one ⌘Z restores the bytes before the typing",
	);
	await undoTo(context, source, "a second ⌘Z turns the caption off");
	expect(errors, "console errors and page errors").toEqual([]);
};

const addLine =
	(which: Which, text: string) => async (context: ContractContext) => {
		const { page, readDisk } = context;
		const source = await openVariant(context);
		const figure = await reveal(page, which);
		await expectCaption(figure, text, text.split("\n").length);
		const dialog = await openPictureSettings(page, which);
		const field = altField(dialog);
		await expect(field, "the field shows the real lines").toHaveValue(text);
		await field.click();
		await caretToEnd(field);
		await page.keyboard.press("Enter");
		await page.keyboard.type("Added line");
		await page.keyboard.press("Tab");
		await expectDisk(page, readDisk, which);
		const next = `${text}\nAdded line`;
		await expectCaption(figure, next, next.split("\n").length);
		await closePanel(page);
		await undoTo(context, source, "one ⌘Z restores the exact bytes");
	};

export const inlineEdited = addLine("inline", INLINE_ALT);
export const layoutEdited = addLine("layout", LAYOUT_ALT);

export const captionOffLines = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	const figure = await reveal(page, "plain");
	await expect(figure.locator("img").first()).toBeVisible();
	await expect(caption(figure), "no caption without the switch").toHaveCount(0);
	const dialog = await openPictureSettings(page, "plain");
	await expect(dialog.getByRole("switch", { name: CAPTION })).toHaveAttribute(
		"aria-checked",
		"false",
	);
	const field = altField(dialog);
	await expect(field).toHaveValue(PLAIN_ALT);
	await expect(field).toHaveAccessibleDescription(
		/↵ adds a line, ⌘↵ moves on\.$/,
	);
	await field.click();
	await caretToEnd(field);
	await page.keyboard.press("Enter");
	await page.keyboard.type("second line");
	expect(await focused(field), "↵ keeps the caret in the field").toBe(true);
	await page.evaluate(() => navigator.clipboard.writeText("\npasted line"));
	await page.keyboard.press("ControlOrMeta+V");
	const lines = `${PLAIN_ALT}\nsecond line\npasted line`;
	await expect(field, "a pasted line break is kept").toHaveValue(lines);
	await page.keyboard.press("ControlOrMeta+Enter");
	expect(await focused(field), "⌘↵ moves on").toBe(false);
	await expect(field).toHaveValue(lines);
	await expectDisk(page, readDisk, "plain");
	await expect(caption(figure), "still no caption").toHaveCount(0);
	await closePanel(page);
	await undoTo(context, source, "one ⌘Z restores the exact bytes");
};
