import { expect, test, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "../helpers/editor";
import { resetRealPost, openRealPost } from "../helpers/real-post";
import {
	PICKER_HEIGHT,
	PICKER_SCALE,
	caretAfterAnchor,
	emojiPicker,
	expectInsideWindow,
	typeSlowly,
} from "../helpers/emoji-picker";
import { anchorParagraph } from "../helpers/real-openers";
import { setTheme } from "../helpers/visual-pairs";
import { THEMES } from "../helpers/visual-shots";

const EDGE_REACH = 30;

const caretGap = (page: Page) =>
	anchorParagraph(page).evaluate((paragraph) => {
		const view = window.__postkit!.view;
		const caret = view.coordsAtPos(view.state.selection.head);
		return paragraph.getBoundingClientRect().right - caret.left;
	});

const typeToRightEdge = async (page: Page) => {
	for (let step = 0; step < 120; step += 1) {
		await typeSlowly(page, "ab ");
		if ((await caretGap(page)) <= EDGE_REACH) return;
	}
	throw new Error("the caret never reached the right edge");
};

const nodeBeforeCaret = (page: Page) =>
	page.evaluate(() => {
		const { $head } = window.__postkit!.view.state.selection;
		return $head.nodeBefore?.type.name ?? null;
	});

test.use({
	viewport: { width: 720, height: PICKER_HEIGHT },
	deviceScaleFactor: PICKER_SCALE,
});

test.describe("real post · ':' emoji picker edges at 720px", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
		await caretAfterAnchor(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	for (const theme of THEMES)
		test(`a colon near the right edge keeps the picker 8px inside the window · ${theme}`, async ({
			page,
		}) => {
			await setTheme(page, theme);
			await typeToRightEdge(page);
			await typeSlowly(page, ":");
			const picker = emojiPicker(page);
			await expect(picker).toBeVisible();
			await settleFrames(page);
			const box = (await picker.boundingBox())!;
			const line = (await anchorParagraph(page).boundingBox())!;
			await page.screenshot({
				path: test.info().outputPath(`emoji-edge-720-${theme}.png`),
				clip: {
					x: 0,
					y: Math.max(0, Math.min(box.y, line.y) - 24),
					width: 720,
					height: Math.min(PICKER_HEIGHT, box.height + line.height + 96),
				},
			});
			expectInsideWindow(page, box);
		});

	test("a hard break puts a hardBreak node before the caret and ':' opens there", async ({
		page,
	}) => {
		await page.keyboard.press("Shift+Enter");
		await settleFrames(page);
		expect(await nodeBeforeCaret(page)).toBe("hardBreak");
		await typeSlowly(page, ":");
		await expect(emojiPicker(page)).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(emojiPicker(page)).toHaveCount(0);
	});

	test("':' at the start of an existing paragraph opens the picker", async ({
		page,
	}) => {
		await anchorParagraph(page).evaluate((paragraph) => {
			const view = window.__postkit!.view;
			const start = view.posAtDOM(paragraph, 0);
			const Selection = view.state.selection.constructor as unknown as {
				create: (doc: unknown, pos: number) => never;
			};
			view.dispatch(
				view.state.tr.setSelection(Selection.create(view.state.doc, start)),
			);
			view.focus();
		});
		await syncSelection(page);
		expect(await nodeBeforeCaret(page)).toBeNull();
		await typeSlowly(page, ":");
		await expect(emojiPicker(page)).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(emojiPicker(page)).toHaveCount(0);
	});
});
