import { expect, test } from "@playwright/test";
import { settleFrames, waitForSaved } from "../helpers/editor";
import {
	blockAction,
	chooseBlockAction,
	count,
	hoverText,
	items,
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";

const NESTED_CODE =
	"   ```markdown\n   - List item\n   - Another item\n   - And another item\n   ```\n";
const ORDERED = `1. ~~First item~~\n2. Third item\n${NESTED_CODE}3. Second item\n\n`;
const RENUMBERED = `1. ~~First item~~\n2. Third item\n${NESTED_CODE}\n`;
const THIRD = /^Third item/;
const QUOTE =
	"> Don't communicate by sharing memory, share memory by communicating.[^3]\n>\n> — <cite>Rob Pike</cite>[^1]\n";
const SWAPPED =
	"> — <cite>Rob Pike</cite>[^1]\n>\n> Don't communicate by sharing memory, share memory by communicating.[^3]\n";

test.describe("real post · handle actions", () => {
	test.describe.configure({ timeout: 90_000 });

	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · deleting a list item leaves the rest of the list", async ({
		page,
	}) => {
		const before = await readRealPost();
		expect(before).toContain(ORDERED);
		await hoverText(page, "Second item");
		await chooseBlockAction(page, "Delete");
		await expect(
			page.locator(".postkit-content li", { hasText: "First item" }),
		).toHaveCount(1);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(before.replace(ORDERED, RENUMBERED));
	});

	test("b · deleting a callout paragraph keeps the callout, undo restores its bytes", async ({
		page,
	}) => {
		const before = await readRealPost();
		const callouts = page.locator(
			'.postkit-content .postkit-component[data-component="Callout"]',
		);
		const total = await callouts.count();
		await hoverText(page, "Thrtant");
		await page.getByRole("button", { name: "Block actions" }).click();
		await expect(page.getByRole("menuitem", { name: "Settings" })).toHaveCount(
			0,
		);
		await page.getByRole("menuitem", { name: "Delete" }).click();
		await settleFrames(page);
		await expect(callouts).toHaveCount(total);
		await expect(callouts.filter({ hasText: "Thrtant" })).toHaveCount(0);
		await waitForSaved(page);
		await expect
			.poll(async () => {
				const after = await readRealPost();
				return {
					thrtant: after.includes("Thrtant"),
					smarty: count(after, 'icon="smarty"'),
				};
			})
			.toEqual({ thrtant: false, smarty: count(before, 'icon="smarty"') });
		await page.keyboard.press("Meta+z");
		await waitForSaved(page);
		await expect.poll(() => readRealPost(), { timeout: 10_000 }).toBe(before);
	});

	test("c · a list item moves and duplicates inside its list", async ({
		page,
	}) => {
		const lists = await page.locator(".postkit-content ol").count();
		await blockAction(page, "First item", "Move down");
		await expect(items(page, "Third item")).toHaveText([
			THIRD,
			"First item",
			"Second item",
		]);
		await blockAction(page, "Third item", "Duplicate");
		await expect(items(page, "Third item")).toHaveText([
			THIRD,
			THIRD,
			"First item",
			"Second item",
		]);
		await expect(page.locator(".postkit-content ol")).toHaveCount(lists);
	});

	test("d · deleting a list's only item removes the list", async ({ page }) => {
		const before = await readRealPost();
		expect(before).toContain("- ### H3\n");
		await hoverText(page, "H3", "h3");
		await chooseBlockAction(page, "Delete");
		await expect(page.locator(".postkit-content li h3")).toHaveCount(0);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(before.replace("- ### H3\n\n", ""));
	});

	test("e · a quote paragraph moves inside its quote", async ({ page }) => {
		const before = await readRealPost();
		expect(before).toContain(QUOTE);
		const quotes = await page.locator(".postkit-content blockquote").count();
		await blockAction(page, "Rob Pike", "Move up");
		await expect(page.locator(".postkit-content blockquote")).toHaveCount(
			quotes,
		);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(before.replace(QUOTE, SWAPPED));
	});
});
