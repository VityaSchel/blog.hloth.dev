import { expect, type Page } from "@playwright/test";
import { settleFrames, snapshot, syncSelection } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import {
	choose,
	openFromGrip,
	palette,
	paragraph,
	SECOND,
	THIRD,
} from "./page";
import { armChooser } from "../../helpers/file-chooser";

const MEDIA = "image/*,.heic,.heif,.avif,video/*,.mov";
const IMAGE = "image/*,.heic,.heif,.avif";
const VIDEO = "video/*,.mov";

const tokens = (accept: string) =>
	accept
		.split(",")
		.map((token) => token.trim())
		.sort();

const pickerOf = async (page: Page, label: string) => {
	await openFromGrip(page);
	const { picked: chooser } = await armChooser(page);
	await choose(page, label);
	return chooser;
};

const expectPicker = async (
	page: Page,
	label: string,
	multiple: boolean,
	accept: string,
) => {
	const picker = await pickerOf(page, label);
	expect(picker.isMultiple(), `${label} picks several files`).toBe(multiple);
	expect(tokens((await picker.element().getAttribute("accept")) ?? "")).toEqual(
		tokens(accept),
	);
	await picker.setFiles([]);
	await picker.element().dispatchEvent("cancel");
	await settleFrames(page);
};

export const pickers = async ({ page }: ContractContext) => {
	await expectPicker(page, "Image", true, IMAGE);
	await expectPicker(page, "Carousel", true, MEDIA);
	await expectPicker(page, "Gallery", true, MEDIA);
	await expectPicker(page, "Video", false, VIDEO);
	await expectPicker(page, "Panorama", false, IMAGE);
	await expectPicker(page, "Inline image", false, IMAGE);
};

export const cancelKeepsCaret = async ({ page }: ContractContext) => {
	const picker = await pickerOf(page, "Image");
	await picker.setFiles([]);
	await picker.element().dispatchEvent("cancel");
	await expect(palette(page)).toBeHidden();
	await expect
		.poll(() => page.evaluate(() => window.__postkit!.view.hasFocus()))
		.toBe(true);
	await syncSelection(page);
	const { selection } = await snapshot(page);
	const second = await paragraph(page, SECOND).evaluate((element) => {
		const view = window.__postkit!.view;
		return view.posAtDOM(element, 0);
	});
	expect(selection.from).toBeGreaterThanOrEqual(second);
	expect(selection.from).toBeLessThan(
		await paragraph(page, THIRD).evaluate((element) =>
			window.__postkit!.view.posAtDOM(element, 0),
		),
	);
};

export const insertAbove = async ({ page, caretAt }: ContractContext) => {
	await caretAt(SECOND);
	await page.keyboard.press("Escape");
	await page.keyboard.press("?");
	await expect(palette(page)).toBeVisible();
	await expect(palette(page).getByText("Above", { exact: true })).toBeVisible();
	await choose(page, "Divider");
	await settleFrames(page);
	const before = await paragraph(page, SECOND).evaluate(
		(element) => element.previousElementSibling?.tagName,
	);
	expect(before).toBe("HR");
};

export const filterAndEnter = async ({ page }: ContractContext) => {
	await openFromGrip(page);
	await page.keyboard.type("h2");
	await expect(
		palette(page).locator("[role=option][aria-selected=true]"),
	).toHaveAccessibleName("Heading 2");
	await page.keyboard.press("Enter");
	await expect(palette(page)).toBeHidden();
	const next = await paragraph(page, SECOND).evaluate(
		(element) => element.nextElementSibling?.tagName,
	);
	expect(next).toBe("H2");
	await page.keyboard.type("Typed");
	await expect(
		page.locator(".postkit-content h2", { hasText: "Typed" }),
	).toHaveCount(1);
};

export const emptyState = async ({ page }: ContractContext) => {
	await openFromGrip(page);
	await page.keyboard.type("taz");
	await expect(palette(page).getByText("No blocks match “taz”")).toBeVisible();
	await page.keyboard.press("Backspace");
	await expect(
		palette(page).getByRole("option", { name: "Table" }),
	).toBeVisible();
};
