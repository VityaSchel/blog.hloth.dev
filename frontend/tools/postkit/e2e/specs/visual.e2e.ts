import { expect, test, type Page } from "@playwright/test";
import { openEditor, scrollThrough } from "../helpers/editor";
import { settleVisual } from "../helpers/settle";

const settle = async (page: Page) => {
	await scrollThrough(page);
	await settleVisual(page);
};

const contentClip = async (page: Page) => {
	await page.evaluate(() => window.scrollTo(0, 0));
	const box = (await page.locator(".postkit-content").boundingBox())!;
	return {
		x: Math.round(box.x),
		y: Math.round(box.y),
		width: Math.round(box.width),
		height: Math.floor(box.height),
	};
};

test("editor page renders identically across loads", async ({
	page,
	browserName,
}) => {
	test.skip(browserName !== "chromium", "golden screenshots are Chromium-only");
	await openEditor(page);
	await settle(page);
	expect(
		await page.screenshot({ fullPage: true, clip: await contentClip(page) }),
	).toMatchSnapshot("editor-content.png", { maxDiffPixelRatio: 0.01 });
	await page.reload();
	await openEditor(page);
	await settle(page);
	expect(
		await page.screenshot({ fullPage: true, clip: await contentClip(page) }),
	).toMatchSnapshot("editor-content.png", { maxDiffPixelRatio: 0.01 });
});
