import { expect, test, type Page } from "@playwright/test";
import { gotoPage } from "../helpers/page-source";
import { settleFrames, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realSlug,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { dragBlock } from "../helpers/drag";
import { settleLayout } from "../helpers/layout-settle";
import { reparsedMatches } from "../helpers/drag-parity";

test.use({ viewport: { width: 1280, height: 3200 } });
test.describe.configure({ timeout: 240_000 });

const FENCE = "![Alt text](./full/or/relative/path/of/image)";

const content = (page: Page) => page.locator(".postkit-content");
const fence = (page: Page) =>
	content(page).locator(".postkit-code", { hasText: FENCE });
const item = (page: Page, text: string) =>
	content(page)
		.locator("li")
		.filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) })
		.first();

const pageFence = async (page: Page) => {
	const reader = await page.context().newPage();
	try {
		await gotoPage(reader, realSlug);
		return await reader.evaluate((text) => {
			const pre = Array.from(document.querySelectorAll("article pre")).find(
				(element) => element.textContent?.includes(text),
			);
			const li = pre?.closest("li");
			return li ? li.firstChild?.textContent?.trim() : null;
		}, FENCE);
	} finally {
		await reader.close();
	}
};

test.describe("real post · blocks inside list items", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
		await settleLayout(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("g · a code block dropped into a nested item lands there, indents, and renders inside the item", async ({
		page,
	}) => {
		const orange = item(page, "Orange");
		const { line } = await dragBlock(page, fence(page), async () => {
			await orange.scrollIntoViewIfNeeded();
			const box = (await orange.boundingBox())!;
			return { x: box.x + 60, y: box.y + box.height - 2 };
		});
		expect(line).not.toBeNull();
		await waitForSaved(page);
		await settleFrames(page);
		await expect(
			content(page)
				.locator("li", {
					has: page.locator(".postkit-code", { hasText: FENCE }),
				})
				.first(),
		).toContainText("Orange");
		expect(await readRealPost()).toContain(
			`  - Orange\n    \`\`\`markdown\n    ${FENCE}\n    \`\`\`\n  - 1\n`,
		);
		expect(await reparsedMatches(page)).toBe(true);
		await expect
			.poll(() => pageFence(page), { timeout: 30_000 })
			.toBe("Orange");
	});

	test("g · the nested list refuses a heading and snaps it outside the list", async ({
		page,
	}) => {
		const orange = item(page, "Orange");
		const heading = content(page).locator("h3", { hasText: "Nested list" });
		const { line } = await dragBlock(page, heading, async () => {
			await orange.scrollIntoViewIfNeeded();
			const box = (await orange.boundingBox())!;
			return { x: box.x + 60, y: box.y + box.height - 2 };
		});
		const host = await page.evaluate(() => {
			const text = Array.from(document.querySelectorAll("li"))
				.map((element) => element.textContent)
				.join();
			return text.includes("Nested list");
		});
		expect(line).not.toBeNull();
		expect(host).toBe(false);
	});
});
