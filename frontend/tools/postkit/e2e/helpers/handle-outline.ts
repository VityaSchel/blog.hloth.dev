import { expect, type Locator, type Page } from "@playwright/test";
import { blockHandle, settleFrames, waitForRenders } from "./editor";
import { liftGrip, type Box } from "./drag";
import { handleOwns } from "./handle-owner";

const topSpot = (block: Locator) =>
	block.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const spots = [20, 8, 32].flatMap((dy) =>
			[40, 12, 80].map((dx) => ({ x: box.left + dx, y: box.top + dy })),
		);
		const clear = spots.find(({ x, y }) => {
			const hit = document.elementFromPoint(x, y);
			return hit && element.contains(hit) && hit.tagName !== "IFRAME";
		});
		return clear ?? spots[0];
	});

export const hoverTop = async (page: Page, block: Locator) =>
	expect(async () => {
		await block.scrollIntoViewIfNeeded();
		await waitForRenders(page);
		await settleFrames(page);
		const spot = await topSpot(block);
		await page.mouse.move(spot.x, spot.y);
		await expect(blockHandle(page)).toBeVisible({ timeout: 1000 });
		expect(await handleOwns(block)).toBe(true);
	}).toPass({ timeout: 15_000 });

export const dragGripTo = async (page: Page, grip: Box, target: Locator) => {
	const box = (await target.boundingBox())!;
	await liftGrip(page, grip);
	await page.mouse.move(box.x + 20, box.y + 4, { steps: 12 });
	await settleFrames(page);
	await page.mouse.up();
};

export const nestedItem = (page: Page, text: string) =>
	page.locator(".postkit-content li li", { hasText: text }).first();

export const OUTLINED = [
	(page: Page) => nestedItem(page, "Milk"),
	(page: Page) =>
		page
			.locator(".postkit-content blockquote", { hasText: "Rob Pike" })
			.last()
			.locator(":scope > p")
			.first(),
	(page: Page) =>
		page
			.locator(".postkit-content .postkit-paragraph-fragment", {
				hasText: "Thrtant",
			})
			.first(),
	(page: Page) => page.locator(".postkit-content .postkit-code").first(),
];

export const outlineMatch = (block: Locator) =>
	block.evaluate((element) => {
		const outline = document.querySelector(".postkit-block-target");
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		if (!outline || !handle) return null;
		const view = window.__postkit!.view;
		const own = element.getBoundingClientRect();
		const edge =
			element.tagName === "LI"
				? element.parentElement!.getBoundingClientRect().left
				: own.left;
		const box = outline.getBoundingClientRect();
		const near = (a: number, b: number) => Math.abs(a - b) <= 1;
		return {
			self: view.nodeDOM(Number(handle.dataset.postkitHandle)) === element,
			left: near(box.left, edge),
			top: near(box.top, own.top),
			right: near(box.right, own.right),
			bottom: near(box.bottom, own.bottom),
			outlines: document.querySelectorAll(".postkit-block-target").length,
		};
	});

export const chromeSpot = (component: Locator) =>
	component.evaluate((element) => {
		const slot = element.querySelector("[data-postkit-slot]");
		const piece = Array.from(
			element.querySelectorAll('[contenteditable="false"]'),
		).find((node) => {
			const box = node.getBoundingClientRect();
			return (
				!slot?.contains(node) &&
				!node.contains(slot) &&
				box.width > 8 &&
				box.height > 8
			);
		});
		const box = piece?.getBoundingClientRect();
		return box ? { x: box.left + box.width / 2, y: box.top + 6 } : null;
	});

export const handleOn = (block: Locator) =>
	block.evaluate((element) => {
		const handles = Array.from(
			document.querySelectorAll<HTMLElement>("[data-postkit-handle]"),
		);
		const box = handles[0]?.getBoundingClientRect();
		const range = document.createRange();
		range.selectNodeContents(element);
		const line = Array.from(range.getClientRects()).find(
			(rect) => rect.height > 0,
		);
		return {
			count: handles.length,
			self:
				window.__postkit!.view.nodeDOM(
					Number(handles[0]?.dataset.postkitHandle),
				) === element,
			right: Math.round(box?.right ?? NaN),
			center: Math.round(box ? (box.top + box.bottom) / 2 : NaN),
			line: Math.round(line ? line.top + line.height / 2 : NaN),
			top: Math.round(element.getBoundingClientRect().top),
		};
	});
