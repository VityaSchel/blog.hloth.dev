import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames, waitForRenders, waitForSaved } from "./editor";
import { chooseBlockAction, readRealPost } from "./real-post";
import type { Point } from "./components";

export const TRAVEL_STEPS = 14;

type Delta = { removed: string[]; added: string[] };

type TravelTarget = {
	label: string;
	locate: (page: Page) => Locator;
	delta: Delta;
};

export const TRAVEL_TARGETS: TravelTarget[] = [
	{
		label: "callout slot paragraph",
		locate: (page) =>
			page
				.locator(".postkit-content .postkit-paragraph-fragment", {
					hasText: "Thrtant",
				})
				.first(),
		delta: {
			removed: [
				"",
				'\tThrtant information.<Callout icon="gpl">**CHANGE MIT!!!**</Callout>',
			],
			added: [],
		},
	},
	{
		label: "first paragraph of the second quote",
		locate: (page) =>
			page
				.locator(".postkit-content blockquote", { hasText: "Rob Pike" })
				.last()
				.locator(":scope > p")
				.first(),
		delta: {
			removed: [
				"",
				"> Don't communicate by sharing memory, share memory by communicating.[^3]",
				">",
				"[^3]: ",
			],
			added: [],
		},
	},
	{
		label: "second table",
		locate: (page) => page.locator(".postkit-content > .table-scroll").nth(1),
		delta: {
			removed: [
				"",
				"| Italics   | Bold     | Code   |",
				"| --------- | -------- | ------ |",
				"| _italics_ | **bold** | `code` |",
				"|           |          |        |",
			],
			added: [],
		},
	},
	{
		label: "nested list item",
		locate: (page) =>
			page.locator(".postkit-content li li", { hasText: "Apple" }).first(),
		delta: { removed: ["  - Apple"], added: [] },
	},
];

const handleState = (target: Locator) =>
	target.evaluate((element) => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		if (!handle) return null;
		const pos = Number(handle.dataset.postkitHandle);
		const box = handle.getBoundingClientRect();
		const dom = window.__postkit!.view.nodeDOM(pos);
		return { pos, self: dom === element, top: Math.round(box.top) };
	});

const center = (box: { x: number; y: number; width: number; height: number }) =>
	({ x: box.x + box.width / 2, y: box.y + box.height / 2 }) satisfies Point;

const settledBox = async (page: Page, target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	await expect
		.poll(
			async () => {
				await settleFrames(page);
				await waitForRenders(page);
				const before = JSON.stringify(await target.boundingBox());
				await settleFrames(page);
				return before === JSON.stringify(await target.boundingBox());
			},
			{ timeout: 15_000 },
		)
		.toBe(true);
	return (await target.boundingBox())!;
};

const travelToHandle = async (page: Page, target: Locator) => {
	const start = center(await settledBox(page, target));
	await page.mouse.move(start.x, start.y);
	await settleFrames(page);
	const first = await handleState(target);
	expect(first).toMatchObject({ self: true });
	const grip = page.getByRole("button", { name: "Block actions" });
	const goal = center((await grip.boundingBox())!);
	const seen = [];
	for (let step = 1; step <= TRAVEL_STEPS; step += 1) {
		const progress = step / TRAVEL_STEPS;
		await page.mouse.move(
			start.x + (goal.x - start.x) * progress,
			start.y + (goal.y - start.y) * progress,
		);
		await settleFrames(page);
		seen.push(await handleState(target));
	}
	return { first, seen };
};

export const travelAndDelete = async (
	page: Page,
	target: TravelTarget,
	rest?: (page: Page) => Promise<void>,
) => {
	await waitForSaved(page);
	const before = await readRealPost();
	const travel = await travelToHandle(page, target.locate(page));
	await rest?.(page);
	await chooseBlockAction(page, "Delete");
	await waitForSaved(page);
	await expect.poll(() => readRealPost()).not.toBe(before);
	return { ...travel, delta: lineDelta(before, await readRealPost()) };
};

const lineDelta = (before: string, after: string): Delta => {
	const tally = new Map<string, number>();
	for (const line of before.split("\n"))
		tally.set(line, (tally.get(line) ?? 0) + 1);
	for (const line of after.split("\n"))
		tally.set(line, (tally.get(line) ?? 0) - 1);
	const entries = Array.from(tally.entries());
	return {
		removed: entries.filter(([, n]) => n > 0).map(([line]) => line),
		added: entries.filter(([, n]) => n < 0).map(([line]) => line),
	};
};

export const flushOffset = (block: Locator) =>
	block.evaluate((element) => {
		const handle = document.querySelector<HTMLElement>(
			"[data-postkit-handle]",
		)!;
		const painted = [element, ...Array.from(element.querySelectorAll("*"))]
			.filter((node) => {
				const style = getComputedStyle(node);
				return (
					node.getBoundingClientRect().height > 0 &&
					(/^(IMG|IFRAME|VIDEO|TABLE)$/.test(node.tagName) ||
						!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor))
				);
			})
			.map((node) => node.getBoundingClientRect().top);
		const pos = Number(handle.dataset.postkitHandle);
		return {
			self: window.__postkit!.view.nodeDOM(pos) === element,
			offset: Math.round(
				handle.getBoundingClientRect().top - Math.min(...painted),
			),
		};
	});
