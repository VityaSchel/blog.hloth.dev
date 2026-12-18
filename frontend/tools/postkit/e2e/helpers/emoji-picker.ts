import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { caretAtWordLineEdge } from "./components";
import { ANCHOR, anchorParagraph } from "./real-openers";
import { readRealPost } from "./real-post";
import { renderedPost } from "./rendered";
import { fixtureSlug, readFixture } from "./server";

const LAST_WORD = "eat.";
export const PICKER_WIDTHS = [720, 1280, 1600];
export const PICKER_HEIGHT = 900;
export const PICKER_SCALE = 2;

export const emojiPicker = (page: Page) =>
	page.getByRole("dialog", { name: "Emoji", exact: true });

const CLOSING = "Closing paragraph";

export const caretAfterAnchor = (
	page: Page,
	paragraph = anchorParagraph(page),
	word = LAST_WORD,
) => caretAtWordLineEdge(paragraph, word, "end");

export const typeSlowly = async (page: Page, text: string) => {
	for (const char of text) {
		await page.keyboard.type(char);
		await settleFrames(page);
	}
};

export const expectClosedWhileTyping = async (page: Page, text: string) => {
	for (const char of text) {
		await page.keyboard.type(char);
		await settleFrames(page);
		await expect(emojiPicker(page), `after "${char}"`).toHaveCount(0);
	}
};

export const anchorText = (page: Page) =>
	anchorParagraph(page).evaluate((element) => element.textContent ?? "");

export const optionNames = (picker: Locator) =>
	picker
		.getByRole("option")
		.evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")));

export const highlighted = (picker: Locator) =>
	picker.getByRole("option", { selected: true });

export const emojiInAnchor = (page: Page, icon: string) =>
	anchorParagraph(page).locator(`[data-component="Emoji"] img[alt*="${icon}"]`);

export const savedAnchorLine = async () => {
	const source = await readRealPost();
	return source.split("\n").find((line) => line.startsWith(ANCHOR)) ?? "";
};

export const pickerClip = async (page: Page, picker: Locator) => {
	const box = (await picker.boundingBox())!;
	const line = (await anchorParagraph(page).boundingBox())!;
	const viewport = page.viewportSize()!;
	const left = Math.max(0, Math.min(box.x, line.x) - 24);
	const top = Math.max(0, Math.min(box.y, line.y) - 24);
	const right = Math.min(
		viewport.width,
		Math.max(box.x + box.width, line.x + line.width) + 24,
	);
	const bottom = Math.min(viewport.height, box.y + box.height + 24);
	return { x: left, y: top, width: right - left, height: bottom - top };
};

export const closingParagraph = (page: Page) =>
	page.locator(".postkit-content p", { hasText: CLOSING }).first();

export const savedClosingLine = async () =>
	(await readFixture()).split("\n").find((line) => line.startsWith(CLOSING));

export const renderedEmojis = async (page: Page, icon: string) => {
	const reader = await renderedPost(
		page,
		async (article) =>
			(await article
				.locator("p", { hasText: CLOSING })
				.locator(`img[alt="${icon} emoji"]`)
				.count()) === 1,
		fixtureSlug,
	);
	await reader.close();
};

export const expectUnderColon = async (
	page: Page,
	picker: Locator,
	queryLength: number,
) => {
	const colon = await page.evaluate((back) => {
		const view = window.__postkit!.view;
		return view.coordsAtPos(view.state.selection.head - back);
	}, queryLength);
	const box = (await picker.boundingBox())!;
	expect(Math.abs(box.x - colon.left)).toBeLessThanOrEqual(2);
	expect(box.y).toBeGreaterThan(colon.bottom);
	expect(box.y - colon.bottom).toBeLessThanOrEqual(12);
	expectInsideWindow(page, box);
};

const WINDOW_MARGIN = 8;

export const expectInsideWindow = (
	page: Page,
	box: { x: number; width: number },
) => {
	expect(box.x).toBeGreaterThanOrEqual(WINDOW_MARGIN);
	expect(box.x + box.width).toBeLessThanOrEqual(
		page.viewportSize()!.width - WINDOW_MARGIN,
	);
};
