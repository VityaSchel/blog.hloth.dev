import { expect, type Page } from "@playwright/test";
import path from "node:path";
import {
	editorBlock,
	expectFile,
	FORM_LABELS,
	shotDirectory,
	type FormName,
} from "./image-forms";
import { expectFormParity, openRenderable, PLAIN, wrap } from "./image-chain";
import { eachTheme } from "./visual-shots";

export const displayAs = (page: Page) =>
	page.getByRole("radiogroup", { name: "Display as" });

export const displayAsRadio = (page: Page, form: FormName) =>
	displayAs(page).getByRole("radio", { name: FORM_LABELS[form] });

export const shootThemes = async (page: Page, name: string) => {
	await eachTheme(page, async (theme) => {
		await page.screenshot({
			path: path.join(shotDirectory, `${name}-${theme}.png`),
		});
	});
};

export const inspectorChain = async (
	page: Page,
	width: number,
	forms: FormName[],
	name: string,
) => {
	await page.setViewportSize({ width, height: 900 });
	const original = await openRenderable(page);
	let host: FormName = "Image";
	for (const form of forms) {
		const index = form === "Image" ? 1 : 0;
		const figure =
			host === "Image"
				? editorBlock(page, "Image", 1)
				: editorBlock(page, host, 0).locator('[data-component="Image"]');
		host = form;
		await figure.scrollIntoViewIfNeeded();
		await figure.click({ position: { x: 40, y: 40 } });
		await expect(
			page.getByRole("dialog", { name: "Image settings" }),
		).toBeVisible();
		await displayAsRadio(page, form).click();
		await expectFile(page, original.replace(PLAIN, wrap(form, PLAIN)));
		await expect(displayAsRadio(page, form)).toHaveAttribute(
			"aria-checked",
			"true",
		);
		await expect(editorBlock(page, form, index)).toBeVisible();
		await shootThemes(page, `${name}-${form}-${width}`);
		await expectFormParity(page, form, index, `${name}-${form}-${width}`, [
			width,
		]);
	}
};
