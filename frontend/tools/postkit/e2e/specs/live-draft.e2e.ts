import { expect, test } from "@playwright/test";
import { openEditor, scrollThrough, waitForRenders } from "../helpers/editor";
import { probeHandles } from "../helpers/handles";
import { gotoPage } from "../helpers/page-source";
import {
	collectErrors,
	liveSlug,
	readLiveCopy,
	waitForLivePost,
	writeLiveCopy,
} from "../helpers/live-draft";
import { settleSaves } from "../helpers/settle";

test.describe("live draft · the author's current draft keeps its invariants", () => {
	let source = "";

	test.beforeEach(async ({ page }) => {
		source = await writeLiveCopy();
		await waitForLivePost(page);
	});

	test("opens without errors, handles every top-level block and saves byte-identical", async ({
		page,
	}) => {
		test.setTimeout(240_000);
		const errors = collectErrors(page);
		await openEditor(page, liveSlug);
		await waitForRenders(page);
		await scrollThrough(page);
		const topLevel = (await probeHandles(page))
			.filter((probe) => probe.scope === "doc")
			.map(({ label, count, resolved }) => ({ label, count, resolved }));
		expect(topLevel.length).toBeGreaterThan(0);
		expect(topLevel).toEqual(
			topLevel.map(({ label }) => ({ label, count: 1, resolved: "self" })),
		);
		await page.keyboard.press("ControlOrMeta+s");
		await settleSaves(page);
		expect(await readLiveCopy()).toBe(source);
		expect(errors).toEqual([]);
	});

	test("the page renders", async ({ page }) => {
		const errors = collectErrors(page);
		await expect
			.poll(async () => (await gotoPage(page, liveSlug))?.status(), {
				timeout: 60_000,
			})
			.toBe(200);
		await expect(page.locator("article").first()).toBeVisible();
		await expect(page.locator("vite-error-overlay")).toHaveCount(0);
		expect(errors).toEqual([]);
	});
});
