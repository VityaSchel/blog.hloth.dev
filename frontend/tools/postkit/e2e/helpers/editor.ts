import { expect, type Locator, type Page } from "@playwright/test";
import { fixtureSlug, writeFixture } from "./server";
import { dragSelect } from "./input";

export type EditorSelection = { type: string; from: number; to: number };

const overlayMessage = (page: Page) =>
	page.evaluate(
		() =>
			document
				.querySelector("vite-error-overlay")
				?.shadowRoot?.querySelector(".message")?.textContent ?? null,
	);

const dismissOverlays = () =>
	new MutationObserver(() => {
		for (const overlay of Array.from(
			document.querySelectorAll("vite-error-overlay"),
		)) {
			console.error(
				"[vite overlay]",
				overlay.shadowRoot?.textContent?.trim().slice(0, 400),
			);
			overlay.remove();
		}
	}).observe(document, { childList: true, subtree: true });

export const openEditor = async (page: Page, slug = fixtureSlug) => {
	await page.addInitScript(dismissOverlays);
	await page.goto(`/editor/${slug}`);
	const overlay = await overlayMessage(page);
	if (overlay) throw new Error(`vite error overlay: ${overlay}`);
	await expect(page.locator(".postkit-content")).toBeVisible({
		timeout: 45_000,
	});
	await page.evaluate(() => document.fonts.ready);
	await page.waitForFunction(() => Boolean(window.__postkit));
};

export const snapshot = (page: Page) =>
	page.evaluate(() => window.__postkit!.snapshot());

export const waitForSaved = async (page: Page) => {
	await expect
		.poll(
			async () => {
				const state = await snapshot(page);
				return state.dirty || state.headerPending > 0;
			},
			{ timeout: 20_000 },
		)
		.toBe(false);
};

export const waitForRenders = async (page: Page) => {
	await expect
		.poll(async () => (await snapshot(page)).pendingRenders, {
			timeout: 15_000,
		})
		.toBe(0);
};

export const settleFrames = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			),
	);

export const scrollThrough = async (page: Page) => {
	const height = () =>
		page.evaluate(() => document.documentElement.scrollHeight);
	for (let y = 0; y < (await height()); y += 700) {
		await page.evaluate((top) => window.scrollTo(0, top), y);
		await settleFrames(page);
		await waitForRenders(page);
	}
	await page.evaluate(() => window.scrollTo(0, 0));
	await settleFrames(page);
	await waitForRenders(page);
};

const selectionInSync = (page: Page) =>
	page.evaluate(() => {
		const view = window.__postkit!.view;
		const selection = window.getSelection();
		if (!selection?.anchorNode || !selection.focusNode || !view.hasFocus())
			return false;
		return (
			view.posAtDOM(selection.anchorNode, selection.anchorOffset) ===
				view.state.selection.anchor &&
			view.posAtDOM(selection.focusNode, selection.focusOffset) ===
				view.state.selection.head
		);
	});

export const syncSelection = async (page: Page) => {
	await settleFrames(page);
	await expect.poll(() => selectionInSync(page)).toBe(true);
};

export const placeCaret = async (
	page: Page,
	target: Locator,
	options?: Parameters<Locator["click"]>[0],
) => {
	await target.click(options);
	await syncSelection(page);
};

const LINE_EDGE_KEYS =
	process.platform === "darwin"
		? { start: "Meta+ArrowLeft", end: "Meta+ArrowRight" }
		: { start: "Home", end: "End" };

export const caretToLineEdge = async (page: Page, edge: "start" | "end") => {
	await page.keyboard.press(LINE_EDGE_KEYS[edge]);
	await syncSelection(page);
};

export const caretToLineEnd = (page: Page) => caretToLineEdge(page, "end");

export const selectText = async (
	page: Page,
	target: Locator,
	fraction = 0.6,
) => {
	await dragSelect(page, target, fraction);
	await syncSelection(page);
	await expect
		.poll(async () => {
			const { selection } = await snapshot(page);
			return selection.to - selection.from;
		})
		.toBeGreaterThan(0);
};

export const blockHandle = (page: Page) =>
	page.locator("[data-postkit-handle]");

export const hoverBlock = async (page: Page, target: Locator) => {
	await target.hover();
	await expect(blockHandle(page)).toBeVisible();
};

export const toolbar = (page: Page) =>
	page.getByRole("toolbar", { name: "Formatting" });

export const nodeSelectionState = (page: Page) =>
	page.evaluate(() => {
		const root = document.querySelector(".postkit-content")!;
		const selected = root.querySelector(".is-selected");
		const selection = window.getSelection();
		const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
		const inside = (node: Node) =>
			node !== root && Boolean(selected?.contains(node));
		const aroundNode =
			range !== null &&
			range.startContainer === root &&
			range.endContainer === root &&
			range.endOffset === range.startOffset + 1 &&
			root.childNodes[range.startOffset] === selected;
		const withinNode =
			range !== null &&
			inside(range.startContainer) &&
			inside(range.endContainer);
		return {
			selectedCount: root.querySelectorAll(".is-selected").length,
			domSelectionCoversNode: aroundNode || withinNode,
			hidden: root.classList.contains("ProseMirror-hideselection"),
		};
	});

export const releaseEditor = async (page: Page) => {
	await waitForSaved(page).catch(() => undefined);
	await page
		.route("**/_editor/save", (route) => route.abort())
		.catch(() => undefined);
};

export const resetFixture = async (page: Page) => {
	await releaseEditor(page);
	await writeFixture();
};
