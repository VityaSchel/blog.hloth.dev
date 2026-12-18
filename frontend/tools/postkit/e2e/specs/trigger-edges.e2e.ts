import { expect, test, type Page } from "@playwright/test";
import { settleFrames } from "../helpers/editor";
import {
	caretAtParagraphEnd,
	openRealPost,
	readRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { ANCHOR } from "../helpers/real-openers";
import { emojiPicker, typeSlowly } from "../helpers/emoji-picker";
import {
	MOD,
	PARAGRAPH_END,
	activeLabel,
	caretOffset,
	clickRunEnd,
	compose,
	palette,
	pasteText,
	press,
	shootMenu,
	triggerModes,
	undoRun,
} from "../helpers/trigger-edges";

const title = (page: Page) => page.locator('[aria-label="Title"]');

for (const width of [720, 1280])
	test.describe(`trigger edges · ${width}px`, () => {
		test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

		test.beforeEach(async ({ page }) => {
			await openRealPost(page);
			await caretAtParagraphEnd(page, ANCHOR);
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test("a title click closes the slash palette, keeps focus there, and the run reopens on return", async ({
			page,
		}) => {
			await typeSlowly(page, " /hea");
			await expect(palette(page)).toBeVisible();
			const box = (await palette(page).boundingBox())!;
			expect(width - (box.x + box.width)).toBeGreaterThanOrEqual(8);
			await shootMenu(page, palette(page), `slash-open-${width}`);
			await title(page).click();
			await settleFrames(page);
			await expect(palette(page)).toHaveCount(0);
			expect(await triggerModes(page)).toEqual({
				slash: "closed",
				request: null,
			});
			expect(await activeLabel(page)).toBe("Title");
			await clickRunEnd(page, "/hea");
			await expect(palette(page)).toBeVisible();
			await typeSlowly(page, "d");
			await expect(
				palette(page).getByRole("option", { selected: true }),
			).toContainText("Heading");
			await press(page, "Escape");
			await expect(palette(page)).toHaveCount(0);
			expect((await triggerModes(page)).slash).toBe("dismissed");
			expect(
				await page.evaluate(() => window.__postkit!.snapshot().selection.type),
			).toBe("text");
		});

		test("a title click closes the emoji picker and typing reaches the title", async ({
			page,
		}) => {
			await typeSlowly(page, " :smi");
			await expect(emojiPicker(page)).toBeVisible();
			await title(page).click();
			await settleFrames(page);
			await expect(emojiPicker(page)).toHaveCount(0);
			expect(await activeLabel(page)).toBe("Title");
			await page.keyboard.type("Z");
			await expect(title(page)).toContainText("Z");
		});

		test("redo of a typed query stays closed until typing reopens the palette and the picker", async ({
			page,
		}) => {
			await typeSlowly(page, " /hea");
			await expect(palette(page)).toBeVisible();
			const slashSteps = await undoRun(page, "slash", palette(page));
			await press(page, `${MOD}+Shift+z`, slashSteps);
			await expect(palette(page)).toHaveCount(0);
			await typeSlowly(page, "d");
			await expect(palette(page)).toBeVisible();
			await expect(palette(page).getByRole("option").first()).toContainText(
				"Heading",
			);
			await press(page, "Escape");
			await typeSlowly(page, " :smi");
			await expect(emojiPicker(page)).toBeVisible();
			const emojiSteps = await undoRun(page, "emoji", emojiPicker(page));
			await press(page, `${MOD}+Shift+z`, emojiSteps);
			await expect(emojiPicker(page)).toHaveCount(0);
			await typeSlowly(page, "l");
			await expect(emojiPicker(page)).toBeVisible();
			await shootMenu(page, emojiPicker(page), `emoji-redo-${width}`);
		});

		test("emoji Escape stays closed, undo closes ':', redo restores it closed", async ({
			page,
		}) => {
			await typeSlowly(page, " :sm");
			await expect(emojiPicker(page)).toBeVisible();
			await press(page, "Escape");
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "Backspace");
			await typeSlowly(page, "m");
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "Backspace", 3);
			await typeSlowly(page, ":");
			await expect(emojiPicker(page)).toBeVisible();
			const steps = await undoRun(page, "emoji", emojiPicker(page));
			await press(page, `${MOD}+Shift+z`, steps);
			await expect(emojiPicker(page)).toHaveCount(0);
			await typeSlowly(page, "s");
			await expect(emojiPicker(page)).toBeVisible();
		});

		test("Home and End move the caret out of and back into an open run", async ({
			page,
		}) => {
			await press(page, PARAGRAPH_END);
			await typeSlowly(page, " /hea");
			const end = await caretOffset(page);
			await press(page, "Home");
			expect(await caretOffset(page)).toBeLessThan(end);
			await expect(palette(page)).toHaveCount(0);
			await press(page, "End");
			expect(await caretOffset(page)).toBe(end);
			await expect(palette(page)).toBeVisible();
			await press(page, "Escape");
			await typeSlowly(page, " :smi");
			const emojiEnd = await caretOffset(page);
			await press(page, "Home");
			expect(await caretOffset(page)).toBeLessThan(emojiEnd);
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "End");
			expect(await caretOffset(page)).toBe(emojiEnd);
			await expect(emojiPicker(page)).toBeVisible();
		});

		test("pasted text filters an open run but a pasted trigger never opens", async ({
			page,
		}) => {
			const paste = (text: string) => pasteText(page, text);
			await typeSlowly(page, " ");
			await paste("/");
			await settleFrames(page);
			await expect(palette(page)).toHaveCount(0);
			await press(page, "Backspace");
			await typeSlowly(page, "/");
			await paste("hea");
			await settleFrames(page);
			await expect(palette(page).getByRole("option")).toHaveCount(6);
			await paste("zzzz");
			await settleFrames(page);
			await expect(palette(page)).toHaveCount(0);
			await press(page, "Backspace", 4);
			await expect(palette(page).getByRole("option")).toHaveCount(6);
		});

		test("an IME composition keeps the run open and a committed '/' opens it", async ({
			page,
		}) => {
			await typeSlowly(page, " /");
			await compose(page, "he");
			await expect(palette(page).getByRole("option")).toHaveCount(6);
			await press(page, "Escape");
			await typeSlowly(page, " ");
			await compose(page, "/");
			await expect(palette(page)).toBeVisible();
		});

		test("'/qq' in a new empty paragraph erased back to '/' reopens", async ({
			page,
		}) => {
			const before = await readRealPost();
			await press(page, PARAGRAPH_END);
			await press(page, "Enter");
			await typeSlowly(page, "/qq");
			const narrowed = await palette(page).getByRole("option").count();
			await press(page, "Backspace", 2);
			await expect(palette(page)).toBeVisible();
			expect(await palette(page).getByRole("option").count()).toBeGreaterThan(
				narrowed,
			);
			await press(page, "Escape");
			await press(page, "Backspace", 2);
			await expect.poll(() => readRealPost()).toBe(before);
		});
	});
