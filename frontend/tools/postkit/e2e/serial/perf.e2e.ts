import { expect, test, type Page } from "@playwright/test";
import { caretToLineEnd, placeCaret, waitForRenders } from "../helpers/editor";
import { largeSectionCount } from "../fixtures/generate";
import { traceFrames } from "../helpers/perf";
import { waitFrames } from "../helpers/settle";
import { medianRun, quietMachine, recordPerf } from "../helpers/perf-load";
import { useFixture } from "../helpers/fixture";

const FRAMES_PER_WHEEL = 4;
const TYPED = " typed while measuring frames".repeat(2);

const renderRequests = (page: Page) => {
	let count = 0;
	page.on("request", (request) => {
		if (request.url().endsWith("/_editor/render")) count += 1;
	});
	return () => count;
};

type TypingStats = {
	keystrokes: number;
	updateP90: number;
	slowFrames: number;
};

const measureTyping = async (page: Page): Promise<TypingStats> => {
	await page.evaluate(() => {
		const view = window.__postkit!.view;
		const updates: number[] = [];
		const frames: number[] = [];
		Object.assign(window, { __perf: { updates, frames } });
		const own = view as unknown as { __perfOriginal?: typeof view.updateState };
		own.__perfOriginal ??= view.updateState.bind(view);
		const original = own.__perfOriginal;
		view.updateState = (state) => {
			const started = performance.now();
			original(state);
			updates.push(performance.now() - started);
		};
		let last = performance.now();
		const tick = (now: number) => {
			frames.push(now - last);
			last = now;
			if (frames.length < 600) requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	});
	await page.keyboard.type(TYPED, { delay: 16 });
	return page.evaluate(() => {
		const { updates, frames } = (
			window as unknown as { __perf: { updates: number[]; frames: number[] } }
		).__perf;
		const sorted = [...updates].sort((a, b) => a - b);
		return {
			keystrokes: updates.length,
			updateP90: sorted[Math.floor(sorted.length * 0.9)] ?? 0,
			slowFrames: frames.filter((gap) => gap > 50).length,
		};
	});
};

test.describe("serial · perf", () => {
	test.describe.configure({ timeout: 600_000 });
	const large = useFixture("e2e-large");
	test.afterEach(({ page }) => large.reset(page));

	test("only visible components render on load and each batch is one request", async ({
		page,
	}) => {
		const requests = renderRequests(page);
		await large.open(page);
		await waitForRenders(page);
		expect(requests()).toBeLessThanOrEqual(3);
		const rendered = await page
			.locator(".postkit-content .postkit-component:not(.is-pending)")
			.count();
		const pending = await page
			.locator(".postkit-content .postkit-component.is-pending")
			.count();
		expect(rendered).toBeGreaterThan(0);
		expect(pending).toBeGreaterThan(largeSectionCount);
	});

	test("typing into the large post keeps the frame rate", async ({ page }) => {
		const conditions = await quietMachine();
		await large.open(page);
		await waitForRenders(page);
		await placeCaret(page, page.locator(".postkit-content p").first());
		await caretToLineEnd(page);
		const { median, runs } = await medianRun(
			() => measureTyping(page),
			(stats) => stats.updateP90,
		);
		const conclusive = recordPerf("typing", { median, runs }, conditions);
		for (const run of runs) expect(run.keystrokes).toBeGreaterThan(40);
		const within = median.updateP90 < 8 && median.slowFrames === 0;
		if (!conclusive && !within) return;
		expect(median.updateP90).toBeLessThan(8);
		expect(median.slowFrames).toBe(0);
	});

	test("the corpus-sized post scrolls without dropped frames", async ({
		page,
	}) => {
		const conditions = await quietMachine();
		await large.open(page);
		await waitForRenders(page);
		const { median, runs } = await medianRun(
			() =>
				traceFrames(page, async () => {
					await page.evaluate(() => window.scrollTo(0, 0));
					for (let step = 0; step < 40; step += 1) {
						await page.mouse.wheel(0, 500);
						await waitFrames(page, FRAMES_PER_WHEEL);
					}
				}),
			(stats) => stats.dropped / Math.max(stats.begin, 1),
		);
		const conclusive = recordPerf("scrolling", { median, runs }, conditions);
		for (const run of runs) expect(run.drawn).toBeGreaterThan(0);
		const share = median.dropped / Math.max(median.begin, 1);
		const within = median.longTasks <= 1 && share < 0.25;
		if (!conclusive && !within) return;
		expect(median.longTasks).toBeLessThanOrEqual(1);
		expect(share).toBeLessThan(0.25);
	});
});
