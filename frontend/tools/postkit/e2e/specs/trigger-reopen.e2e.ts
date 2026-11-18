import { expect, test, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "../helpers/editor";
import {
	caretAtParagraphEnd,
	openRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { ANCHOR } from "../helpers/real-openers";
import { emojiPicker, typeSlowly } from "../helpers/emoji-picker";
import { compose } from "../helpers/trigger-edges";
import { setTheme } from "../helpers/visual-pairs";
import { THEMES } from "../helpers/visual-shots";

const WIDTHS = [720, 1280];
const HEIGHT = 900;

const press = async (page: Page, key: string, times = 1) => {
	for (let step = 0; step < times; step += 1) {
		await page.keyboard.press(key);
		await settleFrames(page);
	}
};

const shoot = async (page: Page, surface: Locator, name: string) => {
	for (const theme of THEMES) {
		await setTheme(page, theme);
		await expect(surface).toBeVisible();
		const box = (await surface.boundingBox())!;
		const top = Math.max(0, box.y - 120);
		await page.screenshot({
			path: test.info().outputPath(`${name}-${theme}.png`),
			clip: {
				x: 0,
				y: top,
				width: page.viewportSize()!.width,
				height: Math.min(HEIGHT - top, box.height + 180),
			},
		});
	}
	await setTheme(page, "light");
};

for (const width of WIDTHS)
	test.describe(`triggers reopen while typing · ${width}px`, () => {
		test.use({
			viewport: { width, height: HEIGHT },
			deviceScaleFactor: 2,
		});

		test.beforeEach(async ({ page }) => {
			await openRealPost(page);
			await caretAtParagraphEnd(page, ANCHOR);
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test("erasing an emoji query back to ':' reopens the picker", async ({
			page,
		}) => {
			await typeSlowly(page, " :zzz");
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "Backspace", 3);
			await expect(emojiPicker(page)).toBeVisible();
			await shoot(page, emojiPicker(page), `trigger-emoji-reopened-${width}`);
			await press(page, "Backspace");
			await expect(emojiPicker(page)).toHaveCount(0);
		});

		test("':' after a digit never opens, even after erasing back", async ({
			page,
		}) => {
			await typeSlowly(page, " 12:30");
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "Backspace", 2);
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "ArrowLeft");
			await press(page, "ArrowRight");
			await expect(emojiPicker(page)).toHaveCount(0);
		});

		test("' a:b' never opens the picker while typing, erasing or moving", async ({
			page,
		}) => {
			for (const char of " a:b") {
				await typeSlowly(page, char);
				await expect(emojiPicker(page), `after "${char}"`).toHaveCount(0);
			}
			await press(page, "Backspace");
			await expect(emojiPicker(page)).toHaveCount(0);
			await press(page, "ArrowLeft");
			await press(page, "ArrowRight");
			await expect(emojiPicker(page)).toHaveCount(0);
		});

		test("a committed IME ':' opens the picker and a composed query filters it", async ({
			page,
		}) => {
			await typeSlowly(page, " ");
			await compose(page, ":");
			await expect(emojiPicker(page)).toBeVisible();
			const all = await emojiPicker(page).getByRole("option").count();
			await compose(page, "sm");
			await expect(emojiPicker(page)).toBeVisible();
			await expect
				.poll(() => emojiPicker(page).getByRole("option").count())
				.toBeLessThan(all);
			await expect(emojiPicker(page).getByRole("option").first()).toBeVisible();
			await shoot(page, emojiPicker(page), `trigger-emoji-ime-${width}`);
		});
	});
