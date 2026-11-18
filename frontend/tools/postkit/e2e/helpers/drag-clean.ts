import { expect, test, type Locator, type Page } from "@playwright/test";
import { loadavg } from "node:os";
import { posOf } from "./drag";
import type { DragRun } from "./drag-perf";
import { quarantinedCheck } from "./quarantine";
import { PERF_LOAD } from "./perf-load";

const timedOnQuietMachine = (detail: string) => {
	const load = loadavg()[0];
	if (load <= PERF_LOAD) return true;
	test.info().annotations.push({
		type: "inconclusive",
		description: `${detail} at load ${load.toFixed(1)} (budgets apply at ${PERF_LOAD} or less)`,
	});
	return false;
};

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
	const timed = timedOnQuietMachine(
		`p95 ${run.stats!.p95} ms, long tasks ${JSON.stringify(run.longTasks)}`,
	);
	if (timed && !quarantinedCheck(moved.page(), "firefox-drag-budget"))
		expect(run.stats!.p95).toBeLessThanOrEqual(4);
	expect(run.stats!.measures).toBeLessThanOrEqual(2);
	expect(run.stats!.updatesAfterDrop).toBe(0);
	expect({ mutations: run.lineMutations, frames: run.lineFrames }).toEqual({
		mutations: 0,
		frames: 0,
	});
	if (timed)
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
