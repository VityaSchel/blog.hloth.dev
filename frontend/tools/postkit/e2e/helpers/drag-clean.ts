import { expect, type Locator, type Page } from "@playwright/test";
import { posOf } from "./drag";
import type { DragRun } from "./drag-perf";
import { quarantinedCheck } from "./quarantine";

const landingOf = (page: Page, pos: number) =>
	page.evaluate((at) => {
		const $pos = window.__postkit!.view.state.doc.resolve(at);
		const previous = $pos.parent.maybeChild($pos.index() - 1);
		return {
			before: previous?.textContent.replace(/\s+/g, " ").trim() ?? "",
			hostType: $pos.parent.type.name,
		};
	}, pos);

export const expectCleanDrop = async (
	run: DragRun,
	moved: Locator,
	after?: string,
) => {
	console.log(`[drag perf] ${JSON.stringify(run)}`);
	expect(run.stats).not.toBeNull();
	expect(run.dropped).toBe(true);
	expect(run.stats!.events).toBeGreaterThanOrEqual(30);
	if (!quarantinedCheck(moved.page(), "firefox-drag-budget"))
		expect(run.stats!.p95).toBeLessThanOrEqual(4);
	expect(run.stats!.measures).toBeLessThanOrEqual(2);
	expect(run.stats!.updatesAfterDrop).toBe(0);
	expect({ mutations: run.lineMutations, frames: run.lineFrames }).toEqual({
		mutations: 0,
		frames: 0,
	});
	expect(run.longTasks.filter((duration) => duration > 50)).toEqual([]);
	await expect(moved.page().locator(".postkit-drop-line")).toHaveCount(0);
	const landed = await landingOf(moved.page(), await posOf(moved));
	if (after !== undefined) expect(landed.before).toContain(after);
	if (!run.shown) {
		expect(run.stats!.frames, "no line painted before the drop").toBe(0);
		return;
	}
	expect(landed).toEqual({
		before: run.shown.before,
		hostType: run.shown.hostType,
	});
};
