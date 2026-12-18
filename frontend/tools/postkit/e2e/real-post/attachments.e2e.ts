import { expect, test, type Page } from "@playwright/test";
import {
	settleFrames,
	snapshot,
	syncSelection,
	waitForSaved,
} from "../helpers/editor";
import {
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { caretInChrome } from "../helpers/components";
import { typedAfterComponent, undoTypedAfter } from "../helpers/typed-after";
import { componentRange, paywallRoot } from "../helpers/paywall";

const MULTI_LINE = "<Attachments>\n\tnewtest\n</Attachments>";

const chromeSpots = (page: Page) =>
	paywallRoot(page).evaluate((root) => {
		const rect = (selector: string) =>
			root.querySelector(selector)!.getBoundingClientRect();
		const heading = rect("h6");
		const slot = rect("[data-postkit-slot]");
		const box = rect(".paywall");
		const spots = [
			{ label: "heading", x: heading.left + 24, y: heading.top + 8 },
			{
				label: "gap",
				x: slot.left + 24,
				y: (heading.bottom + box.top) / 2,
			},
			{ label: "above", x: slot.left + 24, y: slot.top - 4 },
			{ label: "below", x: slot.left + 24, y: slot.bottom + 4 },
		];
		return spots.map((spot) => ({
			...spot,
			inside: root.contains(document.elementFromPoint(spot.x, spot.y)),
		}));
	});

const testStart = (page: Page) =>
	paywallRoot(page)
		.locator("[data-postkit-slot]")
		.evaluate((slot) => {
			const walker = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
			let node = walker.nextNode() as Text | null;
			while (node && !node.data.includes("test"))
				node = walker.nextNode() as Text | null;
			const range = document.createRange();
			range.setStart(node!, node!.data.indexOf("test"));
			range.setEnd(node!, node!.data.indexOf("test") + 1);
			const box = range.getBoundingClientRect();
			return { x: box.left + 1, y: box.top + box.height / 2 };
		});

test.describe("real post · Attachments is a block", () => {
	test.beforeEach(async ({ page }) => {
		const source = await realSource();
		await writeRealPost(
			source.replace(
				/<Attachments>[\s\S]*?<\/Attachments>/,
				"## <Attachments>test</Attachments>",
			),
		);
		await openRealPost(page);
		await paywallRoot(page).scrollIntoViewIfNeeded();
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a1 · typing on the heading, above or below the content box types after the Attachments", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		const beforeDoc = await snapshot(page);
		const beforeText = await paywallRoot(page).textContent();
		const range = await componentRange(page, "Attachments");
		for (const spot of await chromeSpots(page)) {
			expect({ spot: spot.label, inside: spot.inside }).toEqual({
				spot: spot.label,
				inside: true,
			});
			await page.mouse.click(spot.x, spot.y);
			await settleFrames(page);
			expect({
				spot: spot.label,
				selection: (await snapshot(page)).selection,
			}).toEqual({ spot: spot.label, selection: { type: "node", ...range } });
			await page.keyboard.type("xy");
			await settleFrames(page);
			expect({
				spot: spot.label,
				chrome: await caretInChrome(page),
				typed: await typedAfterComponent(page),
				text: await paywallRoot(page).textContent(),
			}).toEqual({
				spot: spot.label,
				chrome: false,
				typed: { component: "Attachments", text: "xy" },
				text: beforeText,
			});
			expect({
				spot: spot.label,
				undone: await undoTypedAfter(page, "xy", beforeDoc.hash),
			}).toEqual({ spot: spot.label, undone: true });
			await settleFrames(page);
			const after = await snapshot(page);
			expect({
				spot: spot.label,
				selection: after.selection,
				hash: after.hash,
			}).toEqual({
				spot: spot.label,
				selection: { type: "node", ...range },
				hash: beforeDoc.hash,
			});
		}
		await waitForSaved(page);
		expect(await readRealPost()).toBe(beforeFile);
	});

	test("a2 · Enter at the start of the slot stays inside and undo restores the bytes", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		const beforeDoc = await snapshot(page);
		const range = await componentRange(page, "Attachments");
		const start = await testStart(page);
		await page.mouse.click(start.x, start.y);
		await syncSelection(page);
		expect((await snapshot(page)).selection).toEqual({
			type: "text",
			from: range.from + 2,
			to: range.from + 2,
		});
		await page.keyboard.press("Enter");
		await page.keyboard.type("new");
		await settleFrames(page);
		const slot = paywallRoot(page).locator("[data-postkit-slot]");
		await expect(slot.locator("p")).toHaveCount(2);
		await expect(slot.locator("p").last()).toHaveText("newtest");
		await waitForSaved(page);
		await expect.poll(() => readRealPost()).toContain(MULTI_LINE);
		const written = await readRealPost();
		expect(written).not.toContain("## <Attachments>");
		expect(
			written.replace(MULTI_LINE, "## <Attachments>test</Attachments>"),
		).toBe(beforeFile);
		await page.keyboard.press("ControlOrMeta+z");
		await settleFrames(page);
		expect((await snapshot(page)).hash).toBe(beforeDoc.hash);
		await waitForSaved(page);
		await expect.poll(() => readRealPost()).toBe(beforeFile);
	});
});
