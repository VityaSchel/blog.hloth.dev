import type { Page } from "@playwright/test";
import { settleFrames } from "./editor";

const DONATE = ".paywall > div:last-child > a[href]";

export const hydrateIslands = async (page: Page) => {
	const height = await page.evaluate(
		() => document.documentElement.scrollHeight,
	);
	for (let top = 0; top < height; top += 600) {
		await page.evaluate((y) => window.scrollTo(0, y), top);
		await settleFrames(page);
	}
	await page
		.waitForFunction(
			() => document.querySelectorAll("astro-island[ssr]").length === 0,
			null,
			{ timeout: 20_000 },
		)
		.catch(() => undefined);
	await page.evaluate((selector) => {
		for (const link of Array.from(
			document.querySelectorAll<HTMLAnchorElement>(selector),
		)) {
			link.addEventListener("click", (event) => event.preventDefault(), {
				once: true,
			});
			link.click();
		}
	}, DONATE);
	await page.evaluate(() => window.scrollTo(0, 0));
	await settleFrames(page);
};
