import { expect, test, type Page } from "@playwright/test";
import { settleFrames, waitForRenders } from "../helpers/editor";
import { useFixture } from "../helpers/fixture";

const post = useFixture();

const caretAtTitleEnd = (page: Page) =>
	page.evaluate(() => {
		const title = document.querySelector("h1[aria-label=Title]");
		const selection = window.getSelection();
		if (!title || !selection?.isCollapsed || !selection.focusNode) return false;
		if (!title.contains(selection.focusNode)) return false;
		const before = document.createRange();
		before.setStart(title, 0);
		before.setEnd(selection.focusNode, selection.focusOffset);
		return before.toString().length === (title.textContent ?? "").length;
	});

test.skip(process.platform !== "darwin", "Mod-y is unbound only on macOS");

test.beforeEach(() => post.reset());

test.beforeEach(async ({ page }) => {
	await post.open(page);
	await waitForRenders(page);
});

test.afterEach(async ({ page }) => {
	await post.reset(page);
});

test("the title undoes with ⌘Z, redoes with ⇧⌘Z and leaves ⌘Y unbound", async ({
	page,
}) => {
	const title = page.getByRole("heading", { level: 1 });
	const original = (await title.textContent()) ?? "";
	await title.click();
	await expect(title).toBeFocused();
	await page.keyboard.press("Meta+ArrowDown");
	await expect.poll(() => caretAtTitleEnd(page)).toBe(true);
	await settleFrames(page);
	await page.keyboard.type("W");
	await expect(title).toHaveText(`${original}W`);
	await page.keyboard.press("Meta+KeyZ");
	await expect(title).toHaveText(original);
	await page.keyboard.press("Meta+KeyY");
	await page.keyboard.type("Q");
	await expect(title).toHaveText(`${original}Q`);
	await page.keyboard.press("Meta+KeyZ");
	await expect(title).toHaveText(original);
	await page.keyboard.press("Shift+Meta+KeyZ");
	await expect(title).toHaveText(`${original}Q`);
});
