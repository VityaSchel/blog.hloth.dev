import { expect, test } from "@playwright/test";
import { placeCaret, settleFrames, waitForSaved } from "../helpers/editor";
import {
	hoverBlockStart,
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";

const QUOTED = "share memory by communicating.";

test.describe("real post · insert below", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("f · + inserts below the hovered block even when the caret is elsewhere", async ({
		page,
	}) => {
		const before = await readRealPost();
		await placeCaret(
			page,
			page.locator(".postkit-content > p", { hasText: "Itatur? Quiatae" }),
		);
		const quoted = page
			.locator(".postkit-content blockquote > p", { hasText: QUOTED })
			.last();
		await hoverBlockStart(page, quoted);
		await page.getByRole("button", { name: "Block actions" }).click();
		await page.getByRole("menuitem", { name: "Insert below" }).click();
		const palette = page.getByRole("dialog", { name: "Insert" });
		await expect(palette).toBeVisible();
		await palette.getByRole("option", { name: /Callout/ }).click();
		await expect(palette).toHaveCount(0);
		await settleFrames(page);
		expect(
			await quoted.evaluate(
				(element) =>
					element
						.closest("blockquote")
						?.nextElementSibling?.getAttribute("data-component") ?? null,
			),
		).toBe("Callout");
		await page.keyboard.type("Zbelow");
		await waitForSaved(page);
		const line = before
			.split("\n")
			.find((entry) => entry.includes(QUOTED) && entry.includes("[^3]"))!;
		const CALLOUT = /\n<Callout>\n\s+Zbelow\n<\/Callout>\n/;
		await expect.poll(readRealPost).toMatch(CALLOUT);
		const saved = await readRealPost();
		expect(saved.search(CALLOUT)).toBeGreaterThan(saved.indexOf(line));
	});
});
