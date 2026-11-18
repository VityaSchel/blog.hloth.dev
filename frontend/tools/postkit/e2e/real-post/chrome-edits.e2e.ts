import { expect, test, type Locator } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { wordPoint } from "../helpers/components";

const caretInside = (root: Locator) =>
	root.evaluate((element) =>
		element.contains(document.getSelection()?.anchorNode ?? null),
	);

const TEXT_EDITS = [
	{ icon: "giggity", word: "Giggity" },
	{ icon: "sad", word: "uses" },
	{ icon: "silly-ket", word: "кет" },
	{ icon: "shock", word: "svelte" },
];

test.describe("real post · one-line edits in callouts", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	for (const { icon, word } of TEXT_EDITS)
		test(`b · a text edit in the ${icon} callout stays on its line and one undo restores the bytes`, async ({
			page,
		}) => {
			const beforeFile = await readRealPost();
			const beforeHash = (await snapshot(page)).hash;
			const root = page.locator(
				`.postkit-content [data-component="Callout"]:has([data-postkit-slot]:has-text("${word}"))`,
			);
			await expect(async () => {
				await root.first().scrollIntoViewIfNeeded();
				await settleFrames(page);
				const point = await wordPoint(root.first(), word);
				expect(point).not.toBeNull();
				await page.mouse.click(point!.x, point!.y);
				expect(await caretInside(root.first())).toBe(true);
			}).toPass({ timeout: 10_000 });
			await page.keyboard.type("X");
			await waitForSaved(page);
			await expect
				.poll(() => readRealPost(), { timeout: 10_000 })
				.not.toBe(beforeFile);
			const written = await readRealPost();
			expect(written.replace("X", "")).toBe(beforeFile);
			expect(written).toContain(`<Callout icon="${icon}">`);
			await page.keyboard.press("ControlOrMeta+z");
			await settleFrames(page);
			expect((await snapshot(page)).hash).toBe(beforeHash);
			await waitForSaved(page);
			await expect
				.poll(() => readRealPost(), { timeout: 10_000 })
				.toBe(beforeFile);
		});
});
