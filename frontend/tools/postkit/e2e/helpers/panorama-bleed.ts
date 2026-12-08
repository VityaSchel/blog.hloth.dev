import { expect, type Page } from "@playwright/test";
import { blockHandle, settleFrames, waitForRenders } from "./editor";

export const EDITOR_PANORAMA = '.postkit-content > [data-component="Panorama"]';
export const PAGE_PANORAMA = ".article-content:not([data-postkit]) > .panorama";

export type Rect = { x: number; y: number; width: number; height: number };

const round = (rect: DOMRect | Rect): Rect => ({
	x: Math.round(rect.x),
	y: Math.round(rect.y),
	width: Math.round(rect.width),
	height: Math.round(rect.height),
});

export const showPicture = async (page: Page, block: string, alt: string) => {
	await page
		.locator(block)
		.first()
		.evaluate((element) => element.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	if (await page.evaluate(() => Boolean(window.__postkit)))
		await waitForRenders(page);
	const picture = page.locator(`${block} img[alt="${alt}"]`);
	await expect(picture).toHaveCount(1);
	await picture.evaluate((img) => img.scrollIntoView({ block: "center" }));
	await expect
		.poll(() => picture.evaluate((img: HTMLImageElement) => img.complete))
		.toBe(true);
	await settleFrames(page);
	await settleFrames(page);
	return round((await picture.boundingBox())!);
};

export const frameWidth = (page: Page) =>
	page.evaluate(() => document.documentElement.clientWidth);

export const selectionFrame = (page: Page) =>
	page
		.locator(`${EDITOR_PANORAMA} [data-postkit-visual]`)
		.evaluate((visual) => {
			const box = (element: Element | null) => {
				const rect = element?.getBoundingClientRect();
				return rect
					? [rect.x, rect.y, rect.width, rect.height].map(Math.round)
					: null;
			};
			const after = getComputedStyle(visual, "::after");
			const owner = visual.closest(".postkit-component.is-selected");
			return {
				frame: box(visual),
				picture: box(visual.querySelector("img")),
				drawn: after.content !== "none" && after.position === "absolute",
				inset: [after.top, after.right, after.bottom, after.left],
				ring: after.boxShadow,
				column: owner ? getComputedStyle(owner, "::after").content : "none",
				outline: owner ? getComputedStyle(owner).outlineStyle : "none",
			};
		});

export const expectFrameOnPicture = async (page: Page) => {
	await settleFrames(page);
	const { picture, ...frame } = await selectionFrame(page);
	expect(frame, "the selection frame is the picture's own box").toEqual({
		frame: picture,
		drawn: true,
		inset: ["0px", "0px", "0px", "0px"],
		ring: expect.stringContaining("inset"),
		column: "none",
		outline: "none",
	});
};

export const hoverGrip = async (page: Page, picture: Rect) => {
	await page.mouse.move(1, picture.y + picture.height / 2);
	await page.mouse.move(
		picture.x + picture.width / 2,
		picture.y + picture.height / 2,
		{ steps: 4 },
	);
	await waitForRenders(page);
	await expect(blockHandle(page)).toBeVisible();
	await settleFrames(page);
	return round((await blockHandle(page).boundingBox())!);
};
