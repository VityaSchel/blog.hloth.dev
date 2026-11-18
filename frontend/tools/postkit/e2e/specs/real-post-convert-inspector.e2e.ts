import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	closeMenus,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	editorBlock,
	expectFile,
	formItem,
	openForms,
	WIDTHS as ALL_WIDTHS,
} from "../helpers/image-forms";
import { AUTHOR_WIDTH, gateOr } from "../helpers/deep";

import { CAROUSEL, PAIR } from "../helpers/image-chain";
import {
	displayAs,
	displayAsRadio,
	inspectorChain,
	shootThemes,
} from "../helpers/inspector-chain";

const WIDTHS = gateOr(ALL_WIDTHS, [AUTHOR_WIDTH]);

const VIDEO_CAROUSEL = "<Carousel>\n\t<Video />\n</Carousel>";

test.use({ deviceScaleFactor: 2 });

test.describe("real post · image forms through the inspector", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	for (const width of WIDTHS)
		test(`f · the inspector converts image → carousel → panorama → image at ${width}`, async ({
			page,
		}) => {
			test.setTimeout(480_000);
			await inspectorChain(
				page,
				width,
				["Carousel", "Panorama", "Image"],
				"inspector",
			);
		});

	test("g · the inspector shows why a two-item carousel cannot become one image", async ({
		page,
	}) => {
		const original = await realSource();
		await writeRealPost(original.replace(CAROUSEL, PAIR));
		await openRealPost(page);
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 900 });
			const item = editorBlock(page, "Carousel").locator(
				'[data-component="Image"]',
			);
			await item.first().scrollIntoViewIfNeeded();
			await item.first().click();
			await expect(displayAs(page)).toBeVisible();
			for (const form of ["Image", "Panorama"] as const) {
				await expect(displayAsRadio(page, form)).toHaveAttribute(
					"aria-disabled",
					"true",
				);
				await expect(displayAsRadio(page, form)).toContainText(
					"this carousel has 2 items",
				);
				await displayAsRadio(page, form).click({ force: true });
			}
			await expect(displayAsRadio(page, "Carousel")).toHaveAttribute(
				"aria-checked",
				"true",
			);
			await shootThemes(page, `inspector-disabled-${width}`);
			await page.keyboard.press("Escape");
		}
		await waitForSaved(page);
		await expectFile(page, original.replace(CAROUSEL, PAIR));
	});

	test("h · a carousel holding a video shows why it cannot become an image", async ({
		page,
	}) => {
		const original = await realSource();
		await writeRealPost(original.replace(CAROUSEL, VIDEO_CAROUSEL));
		await openRealPost(page);
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 900 });
			const submenu = await openForms(page, editorBlock(page, "Carousel"));
			for (const form of ["Image", "Panorama"] as const) {
				const item = formItem(submenu, form);
				await expect(item).toHaveAttribute("aria-disabled", "true");
				await expect(item).toContainText("holds an image, not a video");
			}
			await shootThemes(page, `video-disabled-${width}`);
			await formItem(submenu, "Image").click({ force: true });
			await closeMenus(page);
		}
		await waitForSaved(page);
		await expectFile(page, original.replace(CAROUSEL, VIDEO_CAROUSEL));
	});
});
