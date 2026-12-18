import { expect } from "@playwright/test";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { waitForSaved } from "../../helpers/editor";
import {
	blurSwitch,
	DESCRIPTION,
	expectBlurred,
	expectDisk,
	expectSharp,
	openImageSettings,
	PANEL,
	standalone,
} from "./page";

const BYTES = "image-blur.standalone.mdx";

const expectBefore = async (
	{ page, readDisk, before }: ContractContext,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(before);
};

const selectionType = (context: ContractContext) =>
	context.page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const node = (selection as { node?: { type: { name: string } } }).node;
		return node ? node.type.name : selection.toJSON().type;
	});

export const switchByKeyboard = async (context: ContractContext) => {
	const { page, readDisk } = context;
	await openImageSettings(page);
	const toggle = blurSwitch(page);
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	await expect(toggle).toHaveAccessibleDescription(DESCRIPTION);
	await toggle.focus();
	await page.keyboard.press("Space");
	await expect(toggle).toHaveAttribute("aria-checked", "true");
	await expect(toggle, "Space keeps focus on the switch").toBeFocused();
	await expectDisk(page, readDisk, BYTES);
	await page.keyboard.press("Space");
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	await expectBefore(context, "turning it off removes blur and nothing else");
	await page.keyboard.press("Space");
	await expectDisk(page, readDisk, BYTES);
	await page.keyboard.press("Escape");
	await expect(page.locator(PANEL)).toBeHidden();
	await press(page, "history.undo");
	await expectBefore(context, "⌘Z restores the fixture bytes");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, BYTES);
};

export const clickSelectsSharp = async (context: ContractContext) => {
	const { page, readDisk } = context;
	await openImageSettings(page);
	await blurSwitch(page).click();
	await expectDisk(page, readDisk, BYTES);
	const image = await standalone(page);
	await expectSharp(image, "with its settings open the image is sharp");
	await page.keyboard.press("Escape");
	await expect(page.locator(PANEL)).toBeHidden();
	await page.locator(".postkit-content > p").first().click();
	await expect(image).not.toHaveClass(/is-selected/);
	await expectBlurred(image, "at rest the image is blurred like the page");
	await image.click({ position: { x: 60, y: 60 } });
	await expect(image).toHaveClass(/is-selected/);
	expect(await selectionType(context)).toBe("image");
	await expectSharp(
		image,
		"a click selects it sharp and never opens the reveal",
	);
	await expectDisk(page, readDisk, BYTES);
};
