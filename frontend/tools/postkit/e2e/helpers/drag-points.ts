import type { Locator, Page } from "@playwright/test";
import { centerOf } from "./drag";
import { blockHandle, settleFrames } from "./editor";

export const hoverEdge = async (wrapper: Locator) => {
	const page = wrapper.page();
	await wrapper.scrollIntoViewIfNeeded();
	const box = (await wrapper.boundingBox())!;
	await page.mouse.move(box.x - 30, box.y + 6);
	await page.mouse.move(box.x + 4, box.y + 6, { steps: 3 });
	await settleFrames(page);
	return Number(await blockHandle(page).getAttribute("data-postkit-handle"));
};

export const justAbove = (target: Locator) => async () => {
	const box = (await target.boundingBox())!;
	return { x: box.x + 40, y: box.y - 4 };
};

export const justBelow = (target: Locator) => async () => {
	const box = (await target.boundingBox())!;
	return { x: box.x + 40, y: box.y + box.height + 4 };
};

export const pageHeader = (page: Page) => async () => {
	await page.evaluate(() => window.scrollTo(0, 0));
	return centerOf(page.locator("h1").first());
};

export const belowItem = (item: Locator, dx: number) => async () => {
	const box = (await item.boundingBox())!;
	return { x: box.x + dx, y: box.y + box.height };
};

export const midGap = (above: Locator, below: Locator) => {
	let midpoint = 0;
	const point = async () => {
		const top = (await above.boundingBox())!;
		const bottom = (await below.boundingBox())!;
		midpoint = (top.y + top.height + bottom.y) / 2;
		return { x: top.x + 40, y: midpoint };
	};
	return { point, midpoint: () => midpoint };
};

export const contentColumn = (page: Page) =>
	page
		.locator(".postkit-content > p")
		.first()
		.evaluate((element) => {
			const { left, right } = element.getBoundingClientRect();
			return { left, right };
		});

export const spans = (
	line: { left: number; right: number } | null,
	box: { x: number; width: number } | null,
) =>
	Boolean(
		line &&
			box &&
			line.left >= box.x - 1 &&
			line.right <= box.x + box.width + 1,
	);
