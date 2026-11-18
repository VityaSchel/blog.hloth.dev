import { expect, test } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	blockRoots,
	edgeSpots,
	inlineBlockRoots,
	typeOnSpots,
} from "../helpers/edge-grid";

test.describe("real post · component chrome and one-line edits", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("c · a fine grid along all four edges of every block component types nothing", async ({
		page,
	}) => {
		test.setTimeout(300_000);
		const beforeFile = await readRealPost();
		const beforeHash = (await snapshot(page)).hash;
		const roots = blockRoots(page);
		const total = await roots.count();
		expect(await inlineBlockRoots(page).count()).toBeGreaterThanOrEqual(1);
		const failures: string[] = [];
		let clicks = 0;
		for (let index = 0; index < total; index += 1) {
			const root = roots.nth(index);
			const name = await root.getAttribute("data-component");
			await settleFrames(page);
			const spots = await edgeSpots(root);
			clicks += spots.length;
			for (const spot of await typeOnSpots(page, spots, beforeHash))
				failures.push(`${name}#${index} @${spot}`);
		}
		console.log(`[chrome] ${clicks} edge clicks over ${total} components`);
		expect(clicks).toBeGreaterThanOrEqual(total * 20);
		expect(failures).toEqual([]);
		expect((await snapshot(page)).hash).toBe(beforeHash);
		await waitForSaved(page);
		expect(await readRealPost()).toBe(beforeFile);
	});
});
