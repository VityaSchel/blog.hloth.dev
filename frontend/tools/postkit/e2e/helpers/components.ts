import { expect, type Locator, type Page } from "@playwright/test";
import { caretToLineEdge, syncSelection } from "./editor";

export type Point = { x: number; y: number };

export const wordPoint = (target: Locator, word: string) =>
	target.evaluate((element, needle) => {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		let node = walker.nextNode() as Text | null;
		while (node) {
			const index = node.data.indexOf(needle);
			if (index >= 0) {
				const range = document.createRange();
				range.setStart(node, index);
				range.setEnd(node, index + needle.length);
				const rect = range.getBoundingClientRect();
				return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
			}
			node = walker.nextNode() as Text | null;
		}
		return null;
	}, word);

export const chromePoint = (root: Locator) =>
	root.evaluate((element) => {
		const locked = Array.from(
			element.querySelectorAll<HTMLElement>('[contenteditable="false"]'),
		);
		const spots = locked.flatMap((node) => {
			if (node.querySelector('[contenteditable="false"], iframe')) return [];
			if (node.tagName === "IFRAME") return [];
			const rect = node.getBoundingClientRect();
			if (rect.width < 8 || rect.height < 8) return [];
			if (rect.bottom < 0 || rect.top > window.innerHeight) return [];
			return [
				{
					text: node.textContent?.trim().slice(0, 30) ?? "",
					x: rect.left + Math.min(rect.width / 2, 40),
					y: rect.top + Math.min(rect.height / 2, 10),
				},
			];
		});
		return spots.find((spot) => spot.text) ?? spots[0] ?? null;
	});

export const caretInChrome = (page: Page) =>
	page.evaluate(() => {
		const anchor = document.getSelection()?.anchorNode ?? null;
		if (!anchor) return false;
		const element =
			anchor.nodeType === Node.ELEMENT_NODE
				? (anchor as Element)
				: anchor.parentElement;
		const locked = element?.closest('[contenteditable="false"]');
		return Boolean(locked?.closest(".postkit-content"));
	});

export const caretInside = (target: Locator) =>
	target.evaluate((element) => {
		const anchor = document.getSelection()?.anchorNode ?? null;
		return Boolean(anchor && element.contains(anchor));
	});

export const componentRoots = (page: Page) =>
	page.locator(".postkit-content [data-component]");

export const componentNamed = (page: Page, name: string) =>
	page.locator(`.postkit-content .postkit-component[data-component="${name}"]`);

export const caretAtWordLineEdge = async (
	target: Locator,
	word: string,
	edge: "start" | "end",
) => {
	const page = target.page();
	await target.scrollIntoViewIfNeeded();
	const point = await wordPoint(target, word);
	if (!point) throw new Error(`no "${word}" to place the caret at`);
	await page.mouse.click(point.x, point.y);
	await syncSelection(page);
	await caretToLineEdge(page, edge);
};

const lastTextPoint = (target: Locator) =>
	target.evaluate((element) => {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		let last: Text | null = null;
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const locked = node.parentElement?.closest('[contenteditable="false"]');
			if (node.textContent!.trim() && !(locked && element.contains(locked)))
				last = node as Text;
		}
		if (!last) return null;
		const end = last.data.trimEnd().length;
		const range = document.createRange();
		range.setStart(last, end - 1);
		range.setEnd(last, end);
		const rect = range.getBoundingClientRect();
		const box = element.getBoundingClientRect();
		return {
			x: rect.left + rect.width / 2 - box.left,
			y: rect.top + rect.height / 2 - box.top,
		};
	});

const headInBlock = (target: Locator) =>
	target.evaluate((element) => {
		const view = window.__postkit!.view;
		const { $head, empty } = view.state.selection;
		if (!empty || !$head.parent.isTextblock) return "outside";
		const block = view.nodeDOM($head.before());
		if (!block || !(element === block || element.contains(block)))
			return "outside";
		return $head.parentOffset === $head.parent.content.size ? "end" : "inside";
	});

const MAX_STEPS = 8;

export const caretAtBlockEnd = async (target: Locator) => {
	const page = target.page();
	await target.scrollIntoViewIfNeeded();
	if (!(await lastTextPoint(target)))
		throw new Error("no text to place the caret after");
	await expect(async () => {
		const position = (await lastTextPoint(target))!;
		await target.click({ position });
		await syncSelection(page);
		for (
			let step = 0;
			step < MAX_STEPS && (await headInBlock(target)) === "inside";
			step += 1
		) {
			await page.keyboard.press("ArrowRight");
			await syncSelection(page);
		}
		expect(await headInBlock(target)).toBe("end");
	}).toPass({ intervals: [600], timeout: 20_000 });
};
