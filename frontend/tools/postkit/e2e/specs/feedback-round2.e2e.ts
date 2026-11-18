import { expect, test } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";

test.describe("author feedback, second round", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("1 · the title wraps long unbreakable words instead of scrolling", async ({
		page,
	}) => {
		const title = page.getByRole("heading", { level: 1 });
		await title.click();
		await page.keyboard.press("Meta+a");
		await page.keyboard.type(
			"Supercalifragilisticexpialidociousandthensomemoreletters",
		);
		await settleFrames(page);
		const overflow = await title.evaluate((h1) => ({
			scroll: h1.scrollWidth,
			client: h1.clientWidth,
			x: h1.scrollLeft,
		}));
		expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
		expect(overflow.x).toBe(0);
	});

	test("2 · typing *word* in the title becomes italic at once and the toolbar removes it", async ({
		page,
	}) => {
		const title = page.getByRole("heading", { level: 1 });
		const box = (await title.boundingBox())!;
		await title.click({ position: { x: box.width - 4, y: box.height - 6 } });
		await settleFrames(page);
		await page.keyboard.press("Meta+ArrowDown");
		await settleFrames(page);
		await page.keyboard.type(" *now*");
		await expect(title).toContainText("now");
		await expect(title.locator("span.italic")).toHaveCount(2);
		await waitForDisk((text) =>
			text.includes('title: "*Fixture* post for the editor *now*"'),
		);
		await page.keyboard.press("Shift+ArrowLeft");
		await page.keyboard.press("Shift+ArrowLeft");
		await page.keyboard.press("Shift+ArrowLeft");
		const italic = page
			.getByRole("toolbar", { name: "Title formatting" })
			.getByRole("button", { name: "Italic" });
		await expect(italic).toHaveAttribute("aria-pressed", "true");
		await italic.click();
		await expect(title.locator("span.italic")).toHaveCount(1);
		await waitForDisk((text) =>
			text.includes('title: "*Fixture* post for the editor now"'),
		);
	});

	test("3 · the banner popover is not clipped and closes on Escape", async ({
		page,
	}) => {
		await page.getByRole("button", { name: "Banner settings" }).click();
		const dialog = page.getByRole("dialog", { name: "Banner settings" });
		await expect(dialog).toBeVisible();
		const box = (await dialog.boundingBox())!;
		const viewport = page.viewportSize()!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
		expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
		expect(
			await dialog.evaluate((element) => element.closest(".banner-clip")),
		).toBeNull();
		await expect(dialog).not.toContainText("banner.avif");
		await page.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);
	});

	test("4 · the whole read time label is the click target", async ({
		page,
	}) => {
		const label = page.getByRole("button", { name: "Edit read time" });
		await expect(label).toHaveText("3 min read");
		const box = (await label.boundingBox())!;
		await page.mouse.click(box.x + box.width - 5, box.y + box.height / 2);
		await expect(page.getByLabel("Read time in minutes")).toBeFocused();
	});

	test("6 · the excerpt is a Telegram-style preview inside the content column", async ({
		page,
	}) => {
		const card = page.locator("[data-postkit-excerpt]");
		await expect(card.locator(".postkit-excerpt-bar")).toBeVisible();
		await expect(card.locator(".postkit-excerpt-site")).toHaveText(
			"blog.hloth.dev",
		);
		const box = (await card.boundingBox())!;
		const content = (await page
			.locator(".postkit-content > p")
			.first()
			.boundingBox())!;
		expect(box.width).toBeLessThanOrEqual(content.width + 2);
		expect(Math.abs(box.x - content.x)).toBeLessThan(2);
	});
});
