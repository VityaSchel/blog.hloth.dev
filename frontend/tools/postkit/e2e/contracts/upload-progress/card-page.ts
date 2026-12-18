import { expect, type Page } from "@playwright/test";
import { card, editorFocused, isMedia } from "./page";

export const neighbourText = (page: Page, name: string, side: -1 | 1) =>
	card(page, name).evaluate((region, step) => {
		const next = (element: Element) =>
			step < 0 ? element.previousElementSibling : element.nextElementSibling;
		let node = region.closest("[data-upload-slot]");
		node = node && next(node);
		while (node && !node.matches("p, h2")) node = next(node);
		return node?.textContent ?? "";
	}, side);

export const block = (page: Page, text: string) =>
	page.locator(".postkit-content > :is(p, h2)", { hasText: text }).first();

export const caretAtEnd = async (page: Page, text: string) => {
	await block(page, text).click();
	await page.keyboard.press("End");
};

export const focusInCard = (page: Page, name: string) =>
	card(page, name).evaluate((region) =>
		Boolean(
			region.closest("[data-upload-slot]")?.contains(document.activeElement),
		),
	);

export const expectCaretIn = (page: Page, text: string) =>
	expect
		.poll(async () => {
			const focus = await editorFocused(page);
			return focus.inEditor && focus.caretIn.includes(text);
		})
		.toBe(true);

export const failNextPosts = async (page: Page, count: number) => {
	let left = count;
	await page.route(isMedia, (route) => {
		if (route.request().method() !== "POST" || left <= 0)
			return route.fallback();
		left -= 1;
		return route.fulfill({ status: 500, body: "Internal Server Error" });
	});
};

export const scrollAway = (page: Page) =>
	page.evaluate(() => {
		document.body.style.paddingBottom = "4000px";
		window.scrollTo(0, document.documentElement.scrollHeight);
	});
