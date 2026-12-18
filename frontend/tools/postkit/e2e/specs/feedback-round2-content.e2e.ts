import { expect, test } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	selectText,
	toolbar,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";
import { fox } from "../helpers/surfaces";

test.describe("author feedback, second round (content)", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("12 · code, highlight and key share one control with distinct previews", async ({
		page,
	}) => {
		await selectText(page, fox(page), 0.25);
		await expect(
			toolbar(page).getByRole("button", { name: "Inline code" }),
		).toHaveCount(0);
		await expect(
			toolbar(page).getByRole("button", { name: "Highlight" }),
		).toHaveCount(0);
		await toolbar(page).getByRole("button", { name: "Inline style" }).click();
		const menu = page.getByRole("menu", { name: "Inline style" });
		await expect(menu.getByRole("menuitemradio")).toHaveText([
			/Code/,
			/Highlight/,
			/Key/,
		]);
		await expect(menu.locator("code")).toHaveCount(1);
		await expect(menu.locator("mark")).toHaveCount(1);
		await expect(menu.locator("kbd:not([data-slot])")).toHaveCount(1);
		await menu.getByRole("menuitemradio", { name: "Key" }).click();
		await expect(page.locator(".postkit-content kbd")).toHaveCount(1);
		await waitForSaved(page);
		await waitForDisk((text) => text.includes("<kbd>"));
	});

	test("13 · components have no stray whitespace nodes or underlined gaps", async ({
		page,
	}) => {
		const stray = await page
			.locator(".postkit-content .postkit-component")
			.evaluateAll((components) =>
				components.flatMap((component) =>
					Array.from(component.querySelectorAll("a, figure, div")).flatMap(
						(element) =>
							Array.from(element.childNodes)
								.filter(
									(node) =>
										node.nodeType === 3 &&
										!node.textContent?.trim() &&
										!/flex|grid|none/.test(getComputedStyle(element).display),
								)
								.map(() => element.tagName),
					),
				),
			);
		expect(stray).toEqual([]);
	});

	test("14 · typing with a component selected never replaces it", async ({
		page,
	}) => {
		await page
			.locator('.postkit-content [data-component="Attachments"] h6')
			.click();
		await page.keyboard.type("XYZ");
		const ATTACHMENTS = '.postkit-content [data-component="Attachments"]';
		const attachments = page.locator(ATTACHMENTS);
		await expect(attachments).toHaveCount(1);
		await expect(attachments).not.toContainText("XYZ");
		await expect(page.locator(`${ATTACHMENTS} + p`)).toHaveText("XYZ");
		await page.keyboard.press("Enter");
		await page.keyboard.type("After the block");
		await expect(page.locator(`${ATTACHMENTS} + p + p`)).toHaveText(
			"After the block",
		);
	});
});
