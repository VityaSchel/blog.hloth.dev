import { expect, test, type Locator, type Page } from "@playwright/test";
import {
	blockHandle,
	syncSelection,
	settleFrames,
	snapshot,
	toolbar,
	waitForSaved,
} from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { renderedPost } from "../helpers/rendered";
import { wordPoint } from "../helpers/components";
import { checkedStyle, turnInto } from "../helpers/turn-into";

const outputCode = (page: Page) =>
	page
		.locator(".postkit-content pre", {
			hasText: "<title>Example HTML5 Document</title>",
		})
		.first();

const headingsLine = (page: Page) =>
	page.locator(".postkit-content p", { hasText: "The following HTML" }).first();

const nestedMarks = (root: Locator) =>
	root.evaluate(
		(element) =>
			element.querySelectorAll(
				"code strong, code em, code del, code mark, strong code, em code, del code",
			).length,
	);

const MARK_KEYS = [
	"Meta+b",
	"Meta+i",
	"Meta+Shift+x",
	"Meta+e",
	"Meta+Shift+h",
	"Meta+k",
];

test.describe("real post · code takes no formatting", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · a selection in a code block shows no toolbar and ignores mark keys", async ({
		page,
	}) => {
		const code = outputCode(page);
		await code.scrollIntoViewIfNeeded();
		const word = (await wordPoint(code, "Example"))!;
		await page.mouse.click(word.x, word.y);
		await syncSelection(page);
		for (let step = 0; step < 8; step += 1)
			await page.keyboard.press("Shift+ArrowRight");
		await syncSelection(page);
		const selected = await snapshot(page);
		expect(selected.selection.to - selected.selection.from).toBeGreaterThan(0);
		await expect(toolbar(page)).toHaveCount(0);
		const before = await snapshot(page);
		for (const key of MARK_KEYS) {
			await page.keyboard.press(key);
			await settleFrames(page);
		}
		await page.keyboard.press("Escape");
		const after = await snapshot(page);
		expect(after.hash).toBe(before.hash);
		expect(after.selection.to - after.selection.from).toBeGreaterThan(0);
		await expect(toolbar(page)).toHaveCount(0);
		await code.hover({ position: { x: 40, y: 40 } });
		await expect(blockHandle(page)).toBeVisible();
	});

	test("b · bold over a line with inline code never reaches into the code", async ({
		page,
	}) => {
		const line = headingsLine(page);
		await line.scrollIntoViewIfNeeded();
		await line.click({ clickCount: 3, position: { x: 30, y: 8 } });
		await settleFrames(page);
		await expect(toolbar(page)).toBeVisible();
		await page.keyboard.press("Meta+b");
		await settleFrames(page);
		expect(await line.locator("strong").count()).toBeGreaterThan(0);
		expect(await nestedMarks(line)).toBe(0);
		await expect(
			toolbar(page).getByRole("button", { name: "Bold" }),
		).toBeVisible();
		await waitForSaved(page);
		const saved = (await readRealPost())
			.split("\n")
			.find((text) => text.includes("The following HTML"))!;
		expect(saved).toContain("`<h1>`");
		expect(saved.startsWith("**The following HTML")).toBe(true);
		const reader = await renderedPost(page, async (article) =>
			(await article.innerHTML()).includes("<strong>The following HTML"),
		);
		const rendered = reader
			.locator("article p", { hasText: "The following HTML" })
			.first();
		expect(await nestedMarks(rendered)).toBe(0);
		expect(await rendered.innerText()).toBe(await line.innerText());
		await reader.close();
	});

	test("c · turning formatted text into code strips its marks", async ({
		page,
	}) => {
		const note = page
			.locator(".postkit-content p", { hasText: "that you can use" })
			.last();
		await turnInto(page, note, "Code block");
		const code = page.locator(".postkit-content pre", {
			hasText: "Note that you can use Markdown syntax within a blockquote.",
		});
		await expect(code).toHaveCount(1);
		expect(await nestedMarks(code)).toBe(0);
		expect(await checkedStyle(page, code)).toBe("Code block");
		await waitForSaved(page);
		expect(await readRealPost()).toContain(
			"```\nNote that you can use Markdown syntax within a blockquote.\n```",
		);
		const reader = await renderedPost(page, async (article) =>
			(await article.locator("pre").allInnerTexts()).some((text) =>
				text.includes("Note that you can use Markdown syntax within"),
			),
		);
		expect(
			await reader.locator("article pre strong, article pre em").count(),
		).toBe(0);
		await reader.close();
	});
});
