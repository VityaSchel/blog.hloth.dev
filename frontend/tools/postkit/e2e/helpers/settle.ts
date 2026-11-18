import { expect, type Page } from "@playwright/test";
import { settleFrames, snapshot, waitForRenders, waitForSaved } from "./editor";
import { decodeImages } from "./layout-settle";

export const waitFrames = (page: Page, count: number) =>
	page.evaluate(
		(total) =>
			new Promise<void>((resolve) => {
				const tick = (left: number) =>
					left === 0 ? resolve() : requestAnimationFrame(() => tick(left - 1));
				tick(total);
			}),
		count,
	);

export const nextFrame = (page: Page) => waitFrames(page, 1);

export const browserIdle = async (page: Page) => {
	await page.evaluate(
		() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())),
	);
	await settleFrames(page);
};

const runningAnimations = (page: Page) =>
	page.evaluate(() =>
		document
			.getAnimations()
			.filter(
				(animation) =>
					animation.playState === "running" &&
					animation.timeline === document.timeline &&
					animation.effect?.getComputedTiming().iterations !== Infinity,
			)
			.map((animation) => {
				const target = (animation.effect as KeyframeEffect | null)?.target;
				const name =
					animation instanceof CSSTransition
						? animation.transitionProperty
						: animation instanceof CSSAnimation
							? animation.animationName
							: animation.id || "script";
				return `${target?.nodeName.toLowerCase() ?? "?"}.${String(target?.className ?? "").slice(0, 40)} ${name}`;
			}),
	);

export const settleAnimations = async (page: Page) => {
	await expect
		.poll(() => runningAnimations(page), { timeout: 10_000, intervals: [20] })
		.toEqual([]);
	await settleFrames(page);
};

export const quiesce = async (page: Page) => {
	await settleFrames(page);
	if (await page.evaluate(() => Boolean(window.__postkit)))
		await waitForRenders(page);
	await browserIdle(page);
	await settleAnimations(page);
};

export const settleVisual = async (page: Page) => {
	await decodeImages(page);
	await quiesce(page);
};

export const docText = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.state.doc.textContent);

export const settleSaves = async (page: Page) => {
	let previous = "";
	await expect
		.poll(
			async () => {
				await waitForSaved(page);
				await quiesce(page);
				const { hash, dirty, headerPending } = await snapshot(page);
				const settled = !dirty && headerPending === 0 && hash === previous;
				previous = hash;
				return settled;
			},
			{ timeout: 30_000, intervals: [0] },
		)
		.toBe(true);
};
