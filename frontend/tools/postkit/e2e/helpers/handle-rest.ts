import { expect, test, type Page } from "@playwright/test";
import { scrollThrough, settleFrames } from "./editor";
import { openRealPost, realSource, resetRealPost } from "./real-post";
import { TRAVEL_STEPS, TRAVEL_TARGETS, travelAndDelete } from "./travel";

const PAST_DWELL = 400;
const RESTED = ["nested list item", "first paragraph of the second quote"];
const ABOVE = "Xerum, quo qui aut unt";

const handlePos = (page: Page) =>
	page.evaluate(
		() =>
			document.querySelector<HTMLElement>("[data-postkit-handle]")?.dataset
				.postkitHandle ?? null,
	);

const now = (page: Page) => page.evaluate(() => performance.now());

const restPastDwell = async (page: Page) => {
	const since = await now(page);
	await expect
		.poll(() => now(page), { intervals: [50] })
		.toBeGreaterThanOrEqual(since + PAST_DWELL);
};

const restThenDispatch = async (page: Page) => {
	const resting = await handlePos(page);
	await restPastDwell(page);
	await page.evaluate(() => {
		const { view } = window.__postkit!;
		view.dispatch(view.state.tr.setMeta("probe", true));
	});
	await settleFrames(page);
	expect(await handlePos(page)).toBe(resting);
};

const restThenInsertAbove = async (page: Page) => {
	const resting = Number(await handlePos(page));
	await restPastDwell(page);
	await page.evaluate((start) => {
		const { view } = window.__postkit!;
		let at = -1;
		view.state.doc.descendants((node, pos) => {
			if (at < 0 && node.isTextblock && node.textContent.startsWith(start))
				at = pos + 1;
			return at < 0;
		});
		view.dispatch(view.state.tr.insertText("Q", at));
	}, ABOVE);
	await settleFrames(page);
	expect(Number(await handlePos(page))).toBe(resting + 1);
};

const aboveLine = async () =>
	(await realSource()).split("\n").find((line) => line.startsWith(ABOVE))!;

export const handleRestSuite = () =>
	test.describe("real post · the handle rests on its block", () => {
		test.beforeEach(async ({ page }) => {
			await openRealPost(page);
			await scrollThrough(page);
		});

		test.afterEach(({ page }) => resetRealPost(page));

		for (const target of TRAVEL_TARGETS.filter(({ label }) =>
			RESTED.includes(label),
		))
			test(`${target.label}: a transaction while the pointer rests on the grip keeps the handle, and Delete removes only the block`, async ({
				page,
			}) => {
				const { first, seen, delta } = await travelAndDelete(
					page,
					target,
					restThenDispatch,
				);
				expect({ seen, delta }).toEqual({
					seen: Array(TRAVEL_STEPS).fill(first),
					delta: target.delta,
				});
			});

		for (const target of TRAVEL_TARGETS.filter(({ label }) =>
			RESTED.includes(label),
		))
			test(`${target.label}: text typed above while the pointer rests on the grip moves the handle with its block, and Delete removes only the block`, async ({
				page,
			}) => {
				const { delta } = await travelAndDelete(
					page,
					target,
					restThenInsertAbove,
				);
				const line = await aboveLine();
				expect({
					removed: delta.removed.toSorted(),
					added: delta.added,
				}).toEqual({
					removed: [...target.delta.removed, line].toSorted(),
					added: [`Q${line}`],
				});
			});
	});
