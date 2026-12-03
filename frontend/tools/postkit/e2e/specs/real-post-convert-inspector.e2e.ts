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

import { CAROUSEL } from "../helpers/image-chain";
import { shootThemes } from "../helpers/inspector-chain";

const WIDTHS = gateOr(ALL_WIDTHS, [AUTHOR_WIDTH]);

const VIDEO_CAROUSEL = "<Carousel>\n\t<Video />\n</Carousel>";

test.use({ deviceScaleFactor: 2 });

test.describe("real post · image forms through the inspector", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("h · a carousel holding a video offers Regular video and no image forms", async ({
		page,
	}) => {
		const original = await realSource();
		await writeRealPost(original.replace(CAROUSEL, VIDEO_CAROUSEL));
		await openRealPost(page);
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 900 });
			const submenu = await openForms(page, editorBlock(page, "Carousel"));
			const regular = submenu.getByRole("menuitemradio", {
				name: "Regular video",
				exact: true,
			});
			await expect(regular).toBeVisible();
			await expect(regular).not.toHaveAttribute("aria-disabled", "true");
			for (const form of ["Image", "Panorama"] as const)
				await expect(formItem(submenu, form)).toHaveCount(0);
			await shootThemes(page, `video-forms-${width}`);
			await closeMenus(page);
		}
		await waitForSaved(page);
		await expectFile(page, original.replace(CAROUSEL, VIDEO_CAROUSEL));
	});
});
