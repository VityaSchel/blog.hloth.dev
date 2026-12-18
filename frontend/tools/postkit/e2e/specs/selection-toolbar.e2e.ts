import { expect, test } from "@playwright/test";
import {
	selectText,
	settleFrames,
	toolbar,
	waitForRenders,
} from "../helpers/editor";
import { openToolbarMenu } from "../helpers/surfaces";
import { useFixture } from "../helpers/fixture";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(() => post.reset());

const paragraph = "quick brown fox";

test.describe("selection toolbar", () => {
	test.beforeEach(async ({ page }) => {
		await post.open(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await post.reset(page);
	});

	test("opening a toolbar surface near the viewport bottom never scrolls the page", async ({
		page,
	}) => {
		const target = page.locator(".postkit-content p", { hasText: paragraph });
		await target.scrollIntoViewIfNeeded();
		await page.evaluate(() => window.scrollBy(0, -window.innerHeight * 0.35));
		await settleFrames(page);
		await selectText(page, target);
		const before = await page.evaluate(() => window.scrollY);
		for (const name of ["Text style", "Inline style", "Link"]) {
			await toolbar(page).getByRole("button", { name }).click();
			await settleFrames(page);
			expect(await page.evaluate(() => window.scrollY)).toBe(before);
			await page.keyboard.press("Escape");
			await settleFrames(page);
		}
	});

	test("the selection stays highlighted while a menu owns focus", async ({
		page,
	}) => {
		await selectText(
			page,
			page.locator(".postkit-content p", { hasText: paragraph }),
		);
		const highlight = page.locator(".postkit-content .postkit-selection");
		expect(await highlight.count()).toBe(0);
		await openToolbarMenu(page, "Text style");
		expect(await highlight.count()).toBeGreaterThan(0);
		expect(await page.evaluate(() => window.__postkit!.view.hasFocus())).toBe(
			false,
		);
		await page.keyboard.press("Escape");
		await settleFrames(page);
		expect(await highlight.count()).toBe(0);
		expect(await page.evaluate(() => window.__postkit!.view.hasFocus())).toBe(
			true,
		);
	});

	test("the inline style menu removes the active style", async ({ page }) => {
		const open = () => openToolbarMenu(page, "Inline style");
		await selectText(
			page,
			page.locator(".postkit-content p", { hasText: paragraph }),
			0.25,
		);
		const menu = await open();
		await expect(menu.getByRole("menuitem", { name: "Remove" })).toHaveCount(0);
		await menu.getByRole("menuitemradio", { name: "Key" }).click();
		await expect(page.locator(".postkit-content kbd")).toHaveCount(1);
		await (await open()).getByRole("menuitem", { name: "Remove" }).click();
		await expect(page.locator(".postkit-content kbd")).toHaveCount(0);
	});

	test("the toolbar and its menus use 10px containers with 6px controls", async ({
		page,
	}) => {
		await selectText(
			page,
			page.locator(".postkit-content p", { hasText: paragraph }),
		);
		const bar = await toolbar(page).evaluate((element) => ({
			container: getComputedStyle(element).borderRadius,
			control: getComputedStyle(element.querySelector("[data-toolbar-item]")!)
				.borderRadius,
		}));
		expect(bar).toEqual({ container: "10px", control: "6px" });
		const menu = await (
			await openToolbarMenu(page, "Text style")
		).evaluate((element) => ({
			container: getComputedStyle(element).borderRadius,
			item: getComputedStyle(element.querySelector('[role="menuitemradio"]')!)
				.borderRadius,
		}));
		expect(menu).toEqual({ container: "10px", item: "6px" });
	});

	test("the inline style menu renders real code, mark and kbd previews", async ({
		page,
		browserName,
	}) => {
		await selectText(
			page,
			page.locator(".postkit-content p", { hasText: paragraph }),
		);
		const menu = await openToolbarMenu(page, "Inline style");
		await expect(menu.locator("code")).toHaveCount(1);
		await expect(menu.locator("mark")).toHaveCount(1);
		await expect(menu.locator("kbd:not([data-slot])")).toHaveCount(1);
		if (browserName === "chromium")
			await expect(menu).toHaveScreenshot("inline-style-menu.png");
	});
});
