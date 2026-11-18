import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { settleLayout } from "../helpers/layout-settle";
import { measuredDrag } from "../helpers/drag-perf";
import { expectCleanDrop } from "../helpers/drag-clean";
import { justBelow } from "../helpers/drag-points";
import { paragraph } from "../helpers/drag-fixture";

test.use({ viewport: { width: 1280, height: 900 } });
test.describe.configure({ timeout: 300_000 });

test.describe("real post · drag at a short viewport", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
		await settleLayout(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("d · a drag that scrolls the page midway stays in budget", async ({
		page,
	}) => {
		const source = paragraph(page, "Itatur? Quiatae");
		const anchor = paragraph(page, "The following HTML");
		const run = await measuredDrag(page, source, justBelow(anchor), {
			midway: async () => {
				await page.evaluate(() => window.scrollBy(0, -300));
			},
		});
		await expectCleanDrop(run, source, "The following HTML");
		expect(run.shown?.before).toContain("The following HTML");
		await waitForSaved(page);
		expect(await readRealPost()).toContain("is the lowest.\n\nItatur? Quiatae");
	});
});
