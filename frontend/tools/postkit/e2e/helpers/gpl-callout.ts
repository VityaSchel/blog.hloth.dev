import type { Locator, Page } from "@playwright/test";

export const GPL = '<Callout icon="gpl">**CHANGE MIT!!!**</Callout>';

export const edgeOf = (target: Locator, word: string, atEnd = false) =>
	target.evaluate(
		(element, [needle, end]) => {
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const found = (node as Text).data.indexOf(needle);
				if (found < 0) continue;
				const index = end ? found + needle.length - 1 : found;
				const range = document.createRange();
				range.setStart(node, index);
				range.setEnd(node, index + 1);
				const rect = range.getBoundingClientRect();
				const x = end ? rect.right - 1 : rect.left + 1;
				return { x, y: rect.top + rect.height / 2 };
			}
			return null;
		},
		[word, atEnd] as const,
	);

export const gplRoot = (page: Page) =>
	page
		.locator('.postkit-content [data-component="Callout"]', {
			hasText: "CHANGE MIT",
		})
		.last();
