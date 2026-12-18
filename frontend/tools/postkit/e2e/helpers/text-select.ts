import type { Page } from "@playwright/test";

export type TextTarget = { in: string; text: string; collapse?: "end" };

export const selectTextIn = (page: Page, target: TextTarget) =>
	page.evaluate(
		({ selector, text, collapse }) => {
			const root = document.querySelector(selector);
			if (!root) throw new Error(`no ${selector}`);
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const at = node.textContent?.indexOf(text) ?? -1;
				if (at < 0) continue;
				(root.closest("[contenteditable]") as HTMLElement | null)?.focus();
				const range = document.createRange();
				range.setStart(node, collapse ? at + text.length : at);
				range.setEnd(node, at + text.length);
				const selection = getSelection()!;
				selection.removeAllRanges();
				selection.addRange(range);
				return;
			}
			throw new Error(`no text "${text}" in ${selector}`);
		},
		{ selector: target.in, text: target.text, collapse: target.collapse },
	);
