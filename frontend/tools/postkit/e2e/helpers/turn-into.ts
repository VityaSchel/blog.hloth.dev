import { expect, type Locator, type Page } from "@playwright/test";
import {
	blockHandle,
	settleFrames,
	syncSelection,
	toolbar,
	waitForRenders,
} from "./editor";
import { renderedPost } from "./rendered";
import { openSubmenu, openToolbarMenu } from "./surfaces";

const handleOwns = (block: Locator) =>
	block.evaluate((element) => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		if (!handle) return false;
		const dom = window.__postkit!.view.nodeDOM(
			Number(handle.dataset.postkitHandle),
		);
		if (!dom) return false;
		return (
			dom === element ||
			element.contains(dom) ||
			dom === element.closest(".postkit-code")
		);
	});

const openTurnInto = async (page: Page, block: Locator) => {
	await waitForRenders(page);
	await block.scrollIntoViewIfNeeded();
	await expect
		.poll(async () => {
			await block.hover({ position: { x: 12, y: 6 } });
			await settleFrames(page);
			return handleOwns(block);
		})
		.toBe(true);
	await expect(blockHandle(page)).toBeVisible();
	await page.getByRole("button", { name: "Block actions" }).click();
	return openSubmenu(page);
};

const CHECKED = '[role="menuitemradio"][aria-checked="true"]';

const checkedLabel = async (menu: Locator) => {
	const checked = menu.locator(CHECKED);
	await expect(checked).toHaveCount(1);
	return (await checked.innerText()).replace(/[⌥⇧⌃⌘][\s\S]*$/, "").trim();
};

export const checkedStyle = async (page: Page, block: Locator) => {
	const label = await checkedLabel(await openTurnInto(page, block));
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await settleFrames(page);
	return label;
};

const selectStart = async (page: Page, block: Locator) => {
	await block.scrollIntoViewIfNeeded();
	await block.evaluate((element) => {
		window.__postkit!.view.focus();
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		const text = walker.nextNode() as Text;
		const range = document.createRange();
		range.setStart(text, 0);
		range.setEnd(text, Math.min(10, text.data.length));
		getSelection()?.removeAllRanges();
		getSelection()?.addRange(range);
	});
	await syncSelection(page);
};

const collapseSelection = async (page: Page) => {
	await page.evaluate(() => {
		const view = window.__postkit!.view;
		const { selection, doc } = view.state;
		const collapsed = (
			selection.constructor as typeof selection.constructor & {
				create: (doc: unknown, pos: number) => typeof selection;
			}
		).create(doc, selection.from);
		view.dispatch(view.state.tr.setSelection(collapsed));
	});
	await expect(toolbar(page)).toHaveCount(0);
	await settleFrames(page);
};

export const toolbarStyle = async (page: Page, block: Locator) => {
	await selectStart(page, block);
	const label = await checkedLabel(await openToolbarMenu(page, "Text style"));
	await page.keyboard.press("Escape");
	await collapseSelection(page);
	return label;
};

export const toolbarAbsent = async (page: Page, block: Locator) => {
	await selectStart(page, block);
	await settleFrames(page);
	await expect(toolbar(page)).toHaveCount(0);
	return "none";
};

export const toolbarTurnInto = async (
	page: Page,
	block: Locator,
	name: string,
) => {
	await selectStart(page, block);
	const menu = await openToolbarMenu(page, "Text style");
	await menu.getByRole("menuitemradio", { name }).click();
	await settleFrames(page);
	await collapseSelection(page);
};

export const selectAcross = async (page: Page, from: Locator, to: Locator) => {
	const end = await to.elementHandle();
	await from.evaluate((start, last) => {
		window.__postkit!.view.focus();
		const firstText = (element: Element) =>
			document
				.createTreeWalker(element, NodeFilter.SHOW_TEXT)
				.nextNode() as Text;
		const range = document.createRange();
		range.setStart(firstText(start), 2);
		range.setEnd(firstText(last as Element), 5);
		getSelection()?.removeAllRanges();
		getSelection()?.addRange(range);
	}, end);
	await syncSelection(page);
};

export const turnInto = async (page: Page, block: Locator, name: string) => {
	const submenu = await openTurnInto(page, block);
	await submenu.getByRole("menuitemradio", { name }).click();
	await settleFrames(page);
};

const QUOTED_CODE = "blockquote pre";

export const quotedCode = (page: Page) =>
	page.locator(`.postkit-content ${QUOTED_CODE}`).count();

export const sameOnPage = async (
	page: Page,
	editorBlocks: Locator,
	css: string,
	text: string | RegExp,
) => {
	const count = await editorBlocks.count();
	const reader = await renderedPost(
		page,
		async (article) =>
			(await article.locator(css, { hasText: text }).count()) >= count,
	);
	const rendered = reader.locator(`article ${css}`, { hasText: text });
	const pageTexts = await rendered.evaluateAll((elements) =>
		elements.map((element) => {
			const copy = element.cloneNode(true) as Element;
			copy
				.querySelectorAll('a[href^="#"]')
				.forEach((anchor) => anchor.remove());
			return (copy.textContent ?? "").trim();
		}),
	);
	const editorTexts = (await editorBlocks.allInnerTexts()).map((entry) =>
		entry.trim().replace(/#$/, "").trim(),
	);
	expect(pageTexts.slice(-count)).toEqual(editorTexts);
	expect(await reader.locator(`article ${QUOTED_CODE}`).count()).toBe(
		await quotedCode(page),
	);
	await reader.close();
};
