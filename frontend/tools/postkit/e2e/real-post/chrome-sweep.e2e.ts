import { expect, test } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "../helpers/editor";
import {
	openRealPost,
	readRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { caretInChrome } from "../helpers/components";
import {
	blockRoots,
	chromeSpots,
	edgeSpots,
	inlineBlockRoots,
	typeOnSpots,
	uncovered,
} from "../helpers/edge-grid";
import {
	CHROME_GROUPS,
	groupIndices,
	rootNames,
} from "../helpers/chrome-groups";
import { leaveComponent, undoTypedAfter } from "../helpers/typed-after";

test.describe("real post · typing on component chrome, by component", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · every block component belongs to exactly one chrome group", async ({
		page,
	}) => {
		const names = await rootNames(page);
		expect(names.length).toBeGreaterThanOrEqual(18);
		expect(await inlineBlockRoots(page).count()).toBeGreaterThanOrEqual(1);
		const owners = await Promise.all(
			CHROME_GROUPS.map((group) => groupIndices(page, group)),
		);
		const counted = owners.flat().sort((a, b) => a - b);
		console.log(
			`[chrome] ${names.length} components: ${CHROME_GROUPS.map((group, index) => `${group.id} ${owners[index].length}`).join(", ")}`,
		);
		expect(counted).toEqual(names.map((_, index) => index));
	});

	for (const group of CHROME_GROUPS)
		test(`a · typing on the chrome of ${group.id} changes nothing`, async ({
			page,
		}) => {
			test.setTimeout(600_000);
			const beforeFile = await readRealPost();
			const beforeHash = (await snapshot(page)).hash;
			const roots = blockRoots(page);
			const indices = await groupIndices(page, group);
			const failures: string[] = [];
			const perRoot: string[] = [];
			let clicks = 0;
			let covered = 0;
			for (const index of indices) {
				const root = roots.nth(index);
				const name = await root.getAttribute("data-component");
				await settleFrames(page);
				const spots = await chromeSpots(root);
				perRoot.push(`${name}#${index}:${spots.length}`);
				for (const spot of spots) {
					if (!(await uncovered(root, spot))) {
						covered += 1;
						continue;
					}
					await leaveComponent(page);
					await page.mouse.click(spot.x, spot.y);
					await page.keyboard.type("xy");
					await settleFrames(page);
					clicks += 1;
					if (await undoTypedAfter(page, "xy", beforeHash)) continue;
					const after = await snapshot(page);
					if (after.hash !== beforeHash || (await caretInChrome(page)))
						failures.push(`${name}#${index} @${spot.x},${spot.y}`);
					if (after.hash !== beforeHash) break;
				}
			}
			console.log(
				`[chrome] ${group.id}: ${clicks} clicks over ${indices.length} components, ${covered} covered by overlays · ${perRoot.join(" ")}`,
			);
			expect(failures).toEqual([]);
			expect(clicks).toBeGreaterThanOrEqual(indices.length * 10);
			await waitForSaved(page);
			expect(await readRealPost()).toBe(beforeFile);
		});

	for (const group of CHROME_GROUPS)
		test(`c · a fine grid along all four edges of ${group.id} types nothing`, async ({
			page,
		}) => {
			test.setTimeout(600_000);
			const beforeFile = await readRealPost();
			const beforeHash = (await snapshot(page)).hash;
			const roots = blockRoots(page);
			const indices = await groupIndices(page, group);
			const failures: string[] = [];
			let clicks = 0;
			for (const index of indices) {
				const root = roots.nth(index);
				const name = await root.getAttribute("data-component");
				await settleFrames(page);
				const spots = await edgeSpots(root);
				clicks += spots.length;
				for (const spot of await typeOnSpots(page, spots, beforeHash))
					failures.push(`${name}#${index} @${spot}`);
			}
			console.log(
				`[chrome] ${group.id}: ${clicks} edge clicks over ${indices.length} components`,
			);
			expect(clicks).toBeGreaterThanOrEqual(indices.length * 20);
			expect(failures).toEqual([]);
			expect((await snapshot(page)).hash).toBe(beforeHash);
			await waitForSaved(page);
			expect(await readRealPost()).toBe(beforeFile);
		});
});
