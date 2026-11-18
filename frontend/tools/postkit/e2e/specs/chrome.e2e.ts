import { expect, test } from "@playwright/test";
import {
	hoverBlock,
	placeCaret,
	selectText,
	toolbar,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";
import { appendParagraph, fox, second } from "../helpers/surfaces";
import { chooseBlockAction } from "../helpers/real-post";
import { useFixture } from "../helpers/fixture";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(() => post.reset());

test.beforeEach(async ({ page }) => {
	await post.open(page);
	await waitForRenders(page);
});

test.afterEach(async ({ page }) => {
	await post.reset(page);
});

test("the insert palette adds a callout after the current block with the caret inside", async ({
	page,
}) => {
	await placeCaret(page, fox(page));
	await hoverBlock(page, fox(page));
	await page.getByRole("button", { name: "Insert below" }).click();
	await page.getByRole("option", { name: "Callout" }).click();
	await page.keyboard.type("Inside the new callout");
	const blocks = page.locator(".postkit-content > *");
	await expect(blocks.nth(2)).toHaveAttribute("data-component", "Callout");
	await expect(blocks.nth(2)).toContainText("Inside the new callout");
	await waitForSaved(page);
	const source = await waitForDisk((text) =>
		text.includes("Inside the new callout"),
	);
	expect(source).toContain("<Callout>\n\tInside the new callout\n</Callout>");
});

test("block actions move and delete the current block", async ({ page }) => {
	await hoverBlock(page, second(page));
	await chooseBlockAction(page, "Move up");
	await expect(page.locator(".postkit-content > p").first()).toContainText(
		"Second paragraph",
	);
	await hoverBlock(page, second(page));
	await chooseBlockAction(page, "Delete");
	await expect(second(page)).toHaveCount(0);
	await waitForSaved(page);
	const source = await waitForDisk(
		(text) => !text.includes("Second paragraph"),
	);
	expect(source).toContain("## First heading\n\nThe quick brown fox");
});

test("links are added and removed through the popover", async ({ page }) => {
	await selectText(page, fox(page), 0.25);
	await toolbar(page).getByRole("button", { name: "Link" }).click();
	const input = page.getByRole("textbox", { name: "Link URL" });
	await input.fill("https://example.com/fox");
	await input.press("Enter");
	const link = page.locator(
		'.postkit-content a[href="https://example.com/fox"]',
	);
	await expect(link).toHaveCount(1);
	await waitForSaved(page);
	await waitForDisk((text) => text.includes("](https://example.com/fox)"));
	await placeCaret(page, second(page));
	await selectText(page, fox(page), 0.25);
	await toolbar(page).getByRole("button", { name: "Link" }).click();
	await page.getByRole("button", { name: "Remove link" }).click();
	await expect(link).toHaveCount(0);
});

test("markdown shortcuts convert blocks while typing", async ({ page }) => {
	await appendParagraph(page);
	await page.keyboard.type("### Typed heading");
	await expect(page.locator(".postkit-content h3")).toHaveText(
		/^Typed heading$/,
	);
	await page.keyboard.press("Enter");
	await page.keyboard.type("- first bullet");
	await expect(page.locator(".postkit-content ul li").last()).toHaveText(
		"first bullet",
	);
	await waitForSaved(page);
	const source = await waitForDisk((text) =>
		text.includes("### Typed heading"),
	);
	expect(source).toContain("### Typed heading\n\n- first bullet");
});

test("the toolbar and inspector look right", async ({ page, browserName }) => {
	test.skip(browserName !== "chromium", "golden screenshots are Chromium-only");
	await selectText(page, fox(page));
	await expect(toolbar(page)).toHaveScreenshot("toolbar.png");
	await page
		.locator('.postkit-content figure[data-component="Image"] img')
		.click();
	const inspector = page.getByRole("dialog", { name: "Image settings" });
	await expect(inspector).toBeVisible();
	await expect(inspector).toHaveScreenshot("inspector.png");
});
