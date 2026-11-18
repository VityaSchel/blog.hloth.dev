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
				await expect(item).toHaveAccessibleDescription(
					/holds an image, not a video/,
				);
			}
			await shootThemes(page, `video-disabled-${width}`);
			await formItem(submenu, "Image").click({ force: true });
			await closeMenus(page);
		}
		await waitForSaved(page);
		await expectFile(page, original.replace(CAROUSEL, VIDEO_CAROUSEL));
	});
});
