import { expect, type Page } from "@playwright/test";
import {
	gutterLayout,
	siteMarginAt,
} from "blog.hloth.dev-editor/src/chrome/gutter-layout.ts";
import { blockHandle, settleFrames } from "../../helpers/editor";
import { blockOf } from "../block-selection/page";

export const HANDLE = "[data-postkit-handle]";
export const GRIP = `${HANDLE} [aria-haspopup=menu]`;
export const FIRST = "First paragraph";
export const SECOND = "Second paragraph with";
export const THIRD = "Third paragraph closes the prose.";
export const PALETTE = "[data-postkit-palette=insert]";

export const layoutAt = (width: number) =>
	gutterLayout({ frameWidth: width, siteMargin: siteMarginAt(width) });

export const grip = (page: Page) => page.locator(GRIP);

export const handlePos = (page: Page) =>
	blockHandle(page).getAttribute("data-postkit-handle");

export const blockPos = (page: Page, text: string) =>
	page.evaluate((needle) => {
		const { doc } = window.__postkit!.view.state;
		let found = -1;
		doc.descendants((node, pos) => {
			if (found >= 0) return false;
			if (node.isTextblock && node.textContent.startsWith(needle)) found = pos;
			return found < 0;
		});
		return found;
	}, text);

export const pointAtStart = async (page: Page, text: string) => {
	const block = blockOf(page, text);
	await block.scrollIntoViewIfNeeded();
	const box = (await block.boundingBox())!;
	return { x: box.x + 12, y: box.y + 8 };
};

export const hoverOn = async (page: Page, text: string) => {
	const { x, y } = await pointAtStart(page, text);
	let nudge = 4;
	await expect(async () => {
		await settleFrames(page);
		await page.mouse.move(x - nudge, y);
		await page.mouse.move(x, y);
		nudge = nudge === 4 ? 8 : 4;
		await expect(blockHandle(page)).toBeVisible({ timeout: 1_000 });
	}).toPass();
	await expect
		.poll(() => handlePos(page))
		.toBe(String(await blockPos(page, text)));
	await settleFrames(page);
};

export const gripOpen = (page: Page) =>
	expect(grip(page)).toHaveAttribute("aria-expanded", "true");
