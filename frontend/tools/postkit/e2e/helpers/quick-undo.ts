import { expect, type Page } from "@playwright/test";
import { placeCaret, waitForSaved } from "./editor";
import { dropMedia, pasteMedia, type HdrMediaResult } from "./media";
import { readRealPost } from "./real-post";
import { presentFiles } from "./hdr";

const FIGURE = '.postkit-content figure[data-component="Image"]';

const stampFigureAndUndo = ([selector, count]: readonly [string, number]) => {
	const stamps = document.body.dataset;
	new MutationObserver((_, observer) => {
		if (document.querySelectorAll(selector).length <= count) return;
		stamps.figureAt = String(performance.now());
		observer.disconnect();
	}).observe(document.querySelector(".postkit-content")!, {
		childList: true,
		subtree: true,
	});
	document.addEventListener(
		"keydown",
		(event) => {
			if (event.key === "z") stamps.undoAt ??= String(performance.now());
		},
		{ capture: true },
	);
};

export const undoInsideSaveWindow = async (
	page: Page,
	file: string,
	mode: "drop" | "paste",
): Promise<HdrMediaResult> => {
	const figures = page.locator(FIGURE);
	const total = await figures.count();
	const target = page.locator(".postkit-content p").first();
	await target.scrollIntoViewIfNeeded();
	if (mode === "paste") await placeCaret(page, target);
	else await page.locator(".postkit-content").focus();
	await page.evaluate(stampFigureAndUndo, [FIGURE, total] as const);
	const response =
		mode === "drop"
			? await dropMedia(page, target, file)
			: await pasteMedia(page, file);
	expect(response.status).toBe("ok");
	await page.waitForFunction(
		([selector, count]) => document.querySelectorAll(selector).length > count,
		[FIGURE, total] as const,
		{ polling: "raf", timeout: 30_000 },
	);
	await page.keyboard.press("ControlOrMeta+z");
	const gap = await page.evaluate(
		() =>
			Number(document.body.dataset.undoAt) -
			Number(document.body.dataset.figureAt),
	);
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThan(300);
	await expect(figures).toHaveCount(total);
	await waitForSaved(page);
	const [stem] = response.files;
	await expect.poll(readRealPost).not.toContain(stem);
	await expect
		.poll(() => presentFiles(response.files), { timeout: 10_000 })
		.toEqual([]);
	return response;
};
