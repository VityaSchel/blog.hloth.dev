import { expect, test } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { resetRealPost, openRealPost } from "../helpers/real-post";
import {
	PICKER_HEIGHT,
	PICKER_SCALE,
	PICKER_WIDTHS,
	anchorText,
	caretAfterAnchor,
	closingParagraph,
	emojiInAnchor,
	emojiPicker,
	expectClosedWhileTyping,
	highlighted,
	optionNames,
	pickerClip,
	savedAnchorLine,
	savedClosingLine,
	renderedEmojis,
	expectUnderColon,
	typeSlowly,
} from "../helpers/emoji-picker";
import { setTheme } from "../helpers/visual-pairs";
import { THEMES } from "../helpers/visual-shots";

for (const width of PICKER_WIDTHS) {
	test.describe(`real post · ':' emoji picker at ${width}px`, () => {
		test.use({
			viewport: { width, height: PICKER_HEIGHT },
			deviceScaleFactor: PICKER_SCALE,
		});

		test.beforeEach(async ({ page }) => {
			await openRealPost(page);
			await caretAfterAnchor(page);
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test("opens at a textblock start, after whitespace and after a hard break", async ({
			page,
		}) => {
			const picker = emojiPicker(page);
			await page.keyboard.press("Enter");
			await typeSlowly(page, ":");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(picker).toHaveCount(0);
			await page.keyboard.press("Backspace");
			await typeSlowly(page, "word :");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Escape");
			await page.keyboard.press("Shift+Enter");
			await typeSlowly(page, ":");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(picker).toHaveCount(0);
		});

		test("never opens inside a word such as 12:30 or a:b", async ({ page }) => {
			await expectClosedWhileTyping(page, " 12:30 a:b");
			expect(await anchorText(page)).toMatch(/eat\. 12:30 a:b$/);
		});

		test("filters by the query and Enter inserts the Emoji in place of ':coo'", async ({
			page,
		}) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :coo");
			await expect(picker).toBeVisible();
			expect(await optionNames(picker)).toEqual(["cool"]);
			await expect(highlighted(picker)).toHaveAttribute("aria-label", "cool");
			await page.keyboard.press("Enter");
			await expect(picker).toHaveCount(0);
			await expect(emojiInAnchor(page, "cool")).toHaveCount(1);
			expect(await anchorText(page)).not.toContain(":coo");
			await waitForSaved(page);
			await expect
				.poll(savedAnchorLine)
				.toMatch(/eat\. <Emoji icon="cool" \/>$/);
		});

		test("arrows walk the grid and a click inserts the clicked emoji", async ({
			page,
		}) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :s");
			const names = await optionNames(picker);
			expect(names.length).toBeGreaterThan(3);
			await expect(highlighted(picker)).toHaveAttribute(
				"aria-label",
				names[0]!,
			);
			await page.keyboard.press("ArrowRight");
			await expect(highlighted(picker)).toHaveAttribute(
				"aria-label",
				names[1]!,
			);
			await picker.getByRole("option", { name: "smile" }).click();
			await expect(picker).toHaveCount(0);
			await expect(emojiInAnchor(page, "smile")).toHaveCount(1);
			await waitForSaved(page);
			await expect
				.poll(savedAnchorLine)
				.toMatch(/eat\. <Emoji icon="smile" \/>$/);
		});

		test("Escape closes the picker and keeps the typed text", async ({
			page,
		}) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :co");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(picker).toHaveCount(0);
			await expectClosedWhileTyping(page, "o");
			expect(await anchorText(page)).toMatch(/eat\. :coo$/);
		});

		test("a space after ':' with no match closes it", async ({ page }) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :q");
			await expect(picker).toBeVisible();
			await expect(picker).toContainText("No emoji matches");
			await typeSlowly(page, " ");
			await expect(picker).toHaveCount(0);
			expect(await anchorText(page)).toMatch(/eat\. :q $/);
		});

		test("Backspace removing the ':' closes it", async ({ page }) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :c");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Backspace");
			await expect(picker).toBeVisible();
			await page.keyboard.press("Backspace");
			await expect(picker).toHaveCount(0);
			await expectClosedWhileTyping(page, "c");
		});

		test("the open picker sits under the caret in light and dark", async ({
			page,
		}, testInfo) => {
			const picker = emojiPicker(page);
			await typeSlowly(page, " :s");
			await expect(picker).toBeVisible();
			await expectUnderColon(page, picker, 2);
			for (const theme of THEMES) {
				await setTheme(page, theme);
				await settleFrames(page);
				await page.screenshot({
					path: testInfo.outputPath(`emoji-picker-${width}-${theme}.png`),
					clip: await pickerClip(page, picker),
				});
			}
			await page.keyboard.press("Escape");
		});
	});

	test.describe(`fixture post · ':' emoji renders on the page at ${width}px`, () => {
		test.use({
			viewport: { width, height: PICKER_HEIGHT },
			deviceScaleFactor: PICKER_SCALE,
		});

		test.afterEach(async ({ page }) => {
			await resetFixture(page);
		});

		test("the picked Emoji serializes inline and the page renders it", async ({
			page,
		}) => {
			await openEditor(page);
			await waitForRenders(page);
			await caretAfterAnchor(page, closingParagraph(page), "end.");
			await typeSlowly(page, " :joj");
			await expect(emojiPicker(page)).toBeVisible();
			await page.keyboard.press("Enter");
			await expect(emojiPicker(page)).toHaveCount(0);
			await waitForSaved(page);
			await expect
				.poll(savedClosingLine)
				.toMatch(/at the end\. <Emoji icon="jojo" \/>$/);
			await renderedEmojis(page, "jojo");
		});
	});
}
