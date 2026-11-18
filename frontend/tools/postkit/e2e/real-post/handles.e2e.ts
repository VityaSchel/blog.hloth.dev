import { expect, test } from "@playwright/test";
import {
	blockHandle,
	scrollThrough,
	settleFrames,
	waitForSaved,
} from "../helpers/editor";
import { replaceLast } from "../helpers/handles";
import {
	OUTLINED,
	chromeSpot,
	dragGripTo,
	handleOn,
	hoverTop,
	nestedItem,
	outlineMatch,
} from "../helpers/handle-outline";
import { wordPoint } from "../helpers/components";
import { probeSlotPadding } from "../helpers/slot-hover";
import {
	TRAVEL_STEPS,
	TRAVEL_TARGETS,
	flushOffset,
	travelAndDelete,
} from "../helpers/travel";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";

const NESTED = "- Dairy\n  - Milk\n  - Cheese\n\n";
const DRAGGED = NESTED.replace("Milk\n  - Cheese", "Cheese\n  - Milk");

test.describe("real post · block handles", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("c · the embed and every code block put the handle flush with their top", async ({
		page,
	}) => {
		const blocks = [
			page.locator('.postkit-content [data-component="Embed"]').first(),
			...(await page.locator(".postkit-content .postkit-code").all()),
		];
		expect(blocks.length).toBeGreaterThanOrEqual(8);
		for (const [index, block] of blocks.entries()) {
			await hoverTop(page, block);
			const { self, offset } = await flushOffset(block);
			expect({
				index,
				self,
				offset,
				flush: Math.abs(offset) <= 1,
			}).toMatchObject({ index, self: true, flush: true });
		}
	});

	test("d · the handle holds its block while the pointer travels to it", async ({
		page,
	}) => {
		test.setTimeout(120_000);
		await scrollThrough(page);
		for (const target of TRAVEL_TARGETS) {
			const { first, seen, delta } = await travelAndDelete(page, target);
			expect({ label: target.label, seen, delta }).toEqual({
				label: target.label,
				seen: Array(TRAVEL_STEPS).fill(first),
				delta: target.delta,
			});
		}
	});

	test("e · a nested item's handle is indented and drags it among its siblings", async ({
		page,
	}) => {
		const before = await readRealPost();
		expect(before).toContain(NESTED);
		const cheese = nestedItem(page, "Cheese");
		await cheese.scrollIntoViewIfNeeded();
		const outer = page.locator(".postkit-content > ul", { hasText: "Dairy" });
		await outer.locator(":scope > li", { hasText: "Dairy" }).hover({
			position: { x: 12, y: 8 },
		});
		await settleFrames(page);
		const parentGrip = (await blockHandle(page).boundingBox())!;
		await cheese.hover({ position: { x: 12, y: 8 } });
		await settleFrames(page);
		const grip = page.getByRole("button", { name: "Block actions" });
		const box = (await grip.boundingBox())!;
		expect(box.x - parentGrip.x).toBeGreaterThanOrEqual(24);
		await dragGripTo(page, box, nestedItem(page, "Milk"));
		await settleFrames(page);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(replaceLast(before, NESTED, DRAGGED));
	});

	test("f · pointing at the grip outlines only the block it acts on", async ({
		page,
	}) => {
		for (const [index, locate] of OUTLINED.entries()) {
			const block = locate(page);
			await hoverTop(page, block);
			await expect(page.locator(".postkit-block-target")).toHaveCount(0);
			await page.getByRole("button", { name: "Block actions" }).hover();
			await settleFrames(page);
			expect({ index, match: await outlineMatch(block) }).toEqual({
				index,
				match: {
					self: true,
					left: true,
					top: true,
					right: true,
					bottom: true,
					outlines: 1,
				},
			});
		}
	});

	test("g · a component and its slot paragraph share one gutter, one handle at a time", async ({
		page,
	}) => {
		const callout = page
			.locator('.postkit-content [data-component="Callout"]', {
				hasText: "using jsx",
			})
			.first();
		const slot = callout.locator("[data-postkit-slot] p").first();
		await callout.scrollIntoViewIfNeeded();
		const chrome = (await chromeSpot(callout))!;
		await page.mouse.move(chrome.x, chrome.y);
		await settleFrames(page);
		const own = await handleOn(callout);
		const word = (await wordPoint(slot, "using"))!;
		await page.mouse.move(word.x, word.y);
		await settleFrames(page);
		const inner = await handleOn(slot);
		expect({ own, inner }).toMatchObject({
			own: { count: 1, self: true },
			inner: { count: 1, self: true },
		});
		expect(Math.abs(own.right - inner.right)).toBeLessThanOrEqual(1);
		expect(Math.abs(inner.center - inner.line)).toBeLessThanOrEqual(2);
		expect(own.center - 12).toBeGreaterThanOrEqual(own.top - 1);
		expect(own.center).toBeLessThan(inner.line - 2);
	});

	test("h · padding around a slot and past its children resolves to the component, flush with its top", async ({
		page,
	}) => {
		const { hovers, misses } = await probeSlotPadding(page);
		expect(hovers).toBeGreaterThanOrEqual(40);
		expect(misses).toEqual([]);
	});
});
