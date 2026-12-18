import { expect, type Locator, type Page } from "@playwright/test";
import { gotoPage } from "./page-source";
import { realSlug } from "./real-post";

export const renderedPost = async (
	page: Page,
	ready: (article: Locator) => Promise<boolean>,
	slug = realSlug,
) => {
	const reader = await page.context().newPage();
	await expect
		.poll(
			async () => {
				await gotoPage(reader, slug);
				return ready(reader.locator("article").first());
			},
			{ timeout: 30_000, intervals: [500, 1000, 2000] },
		)
		.toBe(true);
	return reader;
};

export const hasText =
	(text: string, css = "*") =>
	(article: Locator) =>
		article
			.locator(css, { hasText: text })
			.count()
			.then((count) => count > 0);

export const nestedGap = (root: Locator, itemText: string) =>
	root.evaluate((element, text) => {
		const item = Array.from(element.querySelectorAll("li")).find(
			(entry) =>
				entry.querySelector(":scope > ul, :scope > ol") &&
				(entry.firstChild?.textContent ?? "").trim().startsWith(text),
		);
		const sublist = item?.querySelector(":scope > ul, :scope > ol");
		if (!item || !sublist) return null;
		return Math.round(
			sublist.getBoundingClientRect().top - item.getBoundingClientRect().top,
		);
	}, itemText);

export const paragraphsInLists = (root: Locator) =>
	root.evaluate(
		(element) =>
			element.querySelectorAll('li:not([id^="user-content-fn"]) > p').length,
	);

export const renderedLists = async (page: Page, item: string) => {
	const reader = await renderedPost(page, hasText(item, "li"));
	const shapes = await reader
		.locator(".article-content:not([data-postkit])")
		.first()
		.evaluate(
			(root, text) =>
				Array.from(root.querySelectorAll(":scope > ul, :scope > ol"))
					.filter((list) => {
						const walker = document.createTreeWalker(
							list,
							NodeFilter.SHOW_TEXT,
						);
						for (let node = walker.nextNode(); node; node = walker.nextNode())
							if (
								node.textContent?.includes(text) &&
								!node.parentElement?.closest("pre")
							)
								return true;
						return false;
					})
					.map((list) => {
						const items = Array.from(list.children);
						const loose = items.some((entry) =>
							entry.querySelector(":scope > p"),
						);
						return `${list.tagName}:${items.length}:${loose ? "loose" : "tight"}`;
					}),
			item,
		);
	await reader.close();
	return shapes;
};
