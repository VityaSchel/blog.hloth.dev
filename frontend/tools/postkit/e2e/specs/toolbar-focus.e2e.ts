import { expect, test, type Page } from "@playwright/test";
import {
	selectText,
	settleFrames,
	toolbar,
	waitForRenders,
} from "../helpers/editor";
import { useFixture } from "../helpers/fixture";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(async ({ page }) => {
	await post.reset();
	await post.open(page);
	await waitForRenders(page);
	await selectText(
		page,
		page.locator(".postkit-content p", { hasText: "quick brown fox" }),
	);
	await expect(toolbar(page)).toBeVisible();
});

test.afterEach(async ({ page }) => {
	await post.reset(page);
});

const docJson = (page: Page) =>
	page.evaluate(() =>
		JSON.stringify(window.__postkit!.view.state.doc.toJSON()),
	);

const focusInToolbar = (page: Page) =>
	page.evaluate(() => {
		const active = document.activeElement;
		const bar = active?.closest('[role="toolbar"][aria-label="Formatting"]');
		const first = bar?.querySelector("button:not(:disabled)");
		return { inBar: Boolean(bar), first: Boolean(first) && first === active };
	});

test.describe("⌃⌘T focuses the formatting toolbar", () => {
	test("by real keys", async ({ page }) => {
		const before = await docJson(page);
		await page.keyboard.press("Control+Meta+KeyT");
		await settleFrames(page);
		expect(await focusInToolbar(page)).toEqual({ inBar: true, first: true });
		expect(await docJson(page)).toBe(before);
	});

	test("with the Russian layout (е on KeyT)", async ({ page }) => {
		const before = await docJson(page);
		const prevented = await page.evaluate(() => {
			const event = new KeyboardEvent("keydown", {
				key: "е",
				code: "KeyT",
				ctrlKey: true,
				metaKey: true,
				bubbles: true,
				cancelable: true,
			});
			window.__postkit!.view.dom.dispatchEvent(event);
			return event.defaultPrevented;
		});
		await settleFrames(page);
		expect(prevented).toBe(true);
		expect(await focusInToolbar(page)).toEqual({ inBar: true, first: true });
		expect(await docJson(page)).toBe(before);
	});
});
