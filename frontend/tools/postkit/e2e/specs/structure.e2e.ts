import { expect, test } from "@playwright/test";
import {
	caretToLineEnd,
	nodeSelectionState,
	placeCaret,
	snapshot,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";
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

test("components adopt their real chrome around an editable slot", async ({
	page,
}) => {
	const image = page.locator('.postkit-content figure[data-component="Image"]');
	await expect(image.locator("img")).toHaveCount(1);
	await expect(image.locator("figcaption p")).toHaveText(
		"A caption under the image",
	);
	await expect(
		image.locator("[contenteditable='false']").first(),
	).toBeVisible();
	await expect(image.locator("figcaption")).not.toHaveAttribute(
		"contenteditable",
		"false",
	);
	const callout = page.locator('.postkit-content [data-component="Callout"]');
	await expect(callout.locator(".callout-content p")).toContainText(
		"A callout with an emoji icon",
	);
	await expect(page.locator(".postkit-content astro-island")).toHaveCount(0);
	await expect(page.locator(".postkit-content .is-pending")).toHaveCount(0);
	await expect(page.locator(".postkit-content img.ph")).toHaveCount(0);
	await expect(
		page.locator('.postkit-content [contenteditable="false"] a[href]'),
	).toHaveCount(0);
});

test("the image figure is not collapsed by the editor", async ({ page }) => {
	const box = await page
		.locator('.postkit-content figure[data-component="Image"] img')
		.boundingBox();
	expect(box?.height ?? 0).toBeGreaterThan(200);
	expect(box?.width ?? 0).toBeGreaterThan(300);
});

test("captions are edited in place and reach the file", async ({ page }) => {
	const caption = page.locator(
		'.postkit-content figure[data-component="Image"] figcaption p',
	);
	await placeCaret(page, caption);
	await caretToLineEnd(page);
	await page.keyboard.type(" edited");
	expect((await snapshot(page)).selection.type).toBe("text");
	await expect(caption).toHaveText("A caption under the image edited");
	await waitForSaved(page);
	const source = await waitForDisk((text) =>
		text.includes("A caption under the image edited"),
	);
	expect(source).toContain(
		'<Image src={banner} alt="The fixture banner used as a content image">\n\tA caption under the image edited\n</Image>',
	);
});

test("clicking chrome selects the whole component", async ({ page }) => {
	await page
		.locator('.postkit-content figure[data-component="Image"] img')
		.click();
	const { selection } = await snapshot(page);
	expect(selection.type).toBe("node");
	expect(await nodeSelectionState(page)).toEqual({
		selectedCount: 1,
		domSelectionCoversNode: true,
		hidden: true,
	});
});
