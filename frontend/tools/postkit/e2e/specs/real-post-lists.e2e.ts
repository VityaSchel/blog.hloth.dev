import { expect, test, type Page } from "@playwright/test";
import { placeCaret, settleFrames, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	hasText,
	nestedGap,
	paragraphsInLists,
	renderedPost,
} from "../helpers/rendered";

const item = (page: Page, text: string) =>
	page.locator(".postkit-content li", { hasText: text }).last();

const caretIn = async (page: Page, text: string) => {
	const target = item(page, text);
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	await placeCaret(page, target, { position: { x: box.width - 4, y: 8 } });
};

const editor = (page: Page) => page.locator(".postkit-content");

const nestAndCompare = async (
	page: Page,
	text: string,
	parent: string,
	expected: string,
) => {
	await caretIn(page, text);
	await page.keyboard.press("Tab");
	await settleFrames(page);
	await waitForSaved(page);
	const file = await readRealPost();
	expect(file).toContain(expected);
	expect(await paragraphsInLists(editor(page))).toBe(0);
	const reader = await renderedPost(page, async (article) =>
		(await article.innerHTML()).includes(text),
	);
	const article = reader.locator("article").first();
	await expect
		.poll(() => nestedGap(article, parent), { timeout: 20_000 })
		.not.toBeNull();
	expect(await paragraphsInLists(article)).toBe(0);
	const pageGap = await nestedGap(article, parent);
	const editorGap = await nestedGap(editor(page), parent);
	expect({ parent, editorGap }).toEqual({ parent, editorGap: pageGap });
	await reader.close();
	return file;
};

test.describe("real post · list nesting", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost();
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · Tab nests an ordered item tightly and Shift-Tab restores the file", async ({
		page,
	}) => {
		const original = await realSource();
		const file = await nestAndCompare(
			page,
			"Second item",
			"Third item",
			"1. ~~First item~~\n2. Third item\n   ```markdown\n   - List item\n   - Another item\n   - And another item\n   ```\n   - Second item\n\n#### Output",
		);
		expect(file.split("\n").length).toBe(original.split("\n").length);
		await caretIn(page, "Second item");
		await page.keyboard.press("Shift+Tab");
		await waitForSaved(page);
		await expect.poll(readRealPost).toBe(original);
	});

	test("b · Tab under the first item keeps the gap equal to the page", async ({
		page,
	}) => {
		await nestAndCompare(
			page,
			"Third item",
			"First item",
			"1. ~~First item~~\n   - Third item\n     ```markdown\n     - List item\n     - Another item\n     - And another item\n     ```\n2. Second item\n",
		);
	});

	test("c · nesting inside a nested bullet list keeps two-space indents", async ({
		page,
	}) => {
		const original = await realSource();
		await nestAndCompare(
			page,
			"Orange",
			"Apple",
			"  - Apple\n    - Orange\n  - 1\n",
		);
		await caretIn(page, "Orange");
		await page.keyboard.press("Shift+Tab");
		await waitForSaved(page);
		await expect.poll(readRealPost).toBe(original);
		const reader = await renderedPost(page, hasText("Orange", "li"));
		expect(await paragraphsInLists(reader.locator("article").first())).toBe(0);
		await reader.close();
	});
});
