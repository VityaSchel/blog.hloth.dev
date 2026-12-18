import { expect, test } from "@playwright/test";
import {
	nodeSelectionState,
	openEditor,
	resetFixture,
	selectText,
	settleFrames,
	snapshot,
	toolbar,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";
import { second } from "../helpers/surfaces";

test.describe("author feedback board", () => {
	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("1 · frontmatter is edited inline in the rendered header", async ({
		page,
	}) => {
		await openEditor(page);
		await waitForRenders(page);
		await expect(
			page.locator("#postkit-frontmatter, .postkit-panel"),
		).toHaveCount(0);
		await expect(
			page.getByRole("heading", { level: 1 }).locator("span.italic"),
		).toHaveText("Fixture");
		await expect(page.getByLabel("Category")).toHaveText("Tutorial");
		await expect(
			page.getByRole("button", { name: "Edit read time" }),
		).toHaveText("3 min read");
		await expect(page.locator("[data-postkit-excerpt]")).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Banner settings" }),
		).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Edit published at:" }),
		).toBeVisible();
		await page.getByLabel("Category").click();
		await page.getByRole("option", { name: "Review", exact: true }).click();
		await waitForDisk((text) => text.includes('category: "review"'));
	});
	test("2 · the selection toolbar follows the content while scrolling", async ({
		page,
	}) => {
		await openEditor(page);
		await waitForRenders(page);
		await selectText(page, second(page));
		const bar = toolbar(page);
		await expect(bar).toBeVisible();
		const before = (await bar.boundingBox())!;
		const scrolled = await page.evaluate(() => {
			const start = window.scrollY;
			window.scrollBy(0, 250);
			return window.scrollY - start;
		});
		await settleFrames(page);
		const after = (await bar.boundingBox())!;
		expect(scrolled).toBeGreaterThan(100);
		expect(Math.round(before.y - after.y)).toBe(scrolled);
		await expect(
			bar.locator("xpath=ancestor::*[@data-slot='popover-content']"),
		).toHaveCount(1);
	});
	test("4 · components are selectable and their data is editable", async ({
		page,
	}) => {
		await openEditor(page);
		await waitForRenders(page);
		await page
			.locator('.postkit-content figure[data-component="Image"] img')
			.click();
		const inspector = page.getByRole("dialog", { name: "Image settings" });
		await expect(inspector).toBeVisible();
		const alt = inspector.getByLabel("Alt text");
		await alt.fill("A brand new alt");
		await alt.press("Tab");
		await inspector.getByLabel("Padded background").click();
		await expect(
			page.locator('.postkit-content figure[data-component="Image"] img'),
		).toHaveAttribute("alt", "A brand new alt");
		await waitForSaved(page);
		const source = await waitForDisk((text) =>
			text.includes('alt="A brand new alt" background'),
		);
		expect(source).toContain(
			'<Image src={banner} alt="A brand new alt" background>',
		);
	});
	test("5 · clicking inside an Attachments block selects that block", async ({
		page,
	}) => {
		await openEditor(page);
		await waitForRenders(page);
		await page
			.locator('.postkit-content [data-component="Attachments"] h6')
			.first()
			.click();
		const { selection } = await snapshot(page);
		expect(selection.type).toBe("node");
		expect(await nodeSelectionState(page)).toEqual({
			selectedCount: 1,
			domSelectionCoversNode: true,
			hidden: true,
		});
		await expect(
			page.locator(
				'.postkit-content [data-component="Attachments"].is-selected',
			),
		).toHaveCount(1);
	});
});
