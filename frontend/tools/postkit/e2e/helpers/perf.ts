import type { CDPSession, Page } from "@playwright/test";
import { rafFrames, type FrameStats } from "./perf-frames";

export type { FrameStats } from "./perf-frames";

type Metrics = Record<string, number>;

export type PerfSession = { cdp: CDPSession | null; page: Page };

export const isChromium = (page: Page) =>
	page.context().browser()?.browserType().name() === "chromium";

const domMetrics = (page: Page): Promise<Metrics> =>
	page.evaluate(() => ({
		Nodes: document.getElementsByTagName("*").length,
	}));

export const metrics = async ({ cdp, page }: PerfSession): Promise<Metrics> => {
	if (!cdp) return domMetrics(page);
	const { metrics: list } = await cdp.send("Performance.getMetrics");
	return Object.fromEntries(list.map((m) => [m.name, m.value]));
};

const cdpFrames = async (
	page: Page,
	action: () => Promise<void>,
): Promise<FrameStats> => {
	const cdp = await page.context().newCDPSession(page);
	const events: { name: string; dur?: number }[] = [];
	cdp.on("Tracing.dataCollected", (e) =>
		events.push(...(e.value as unknown as { name: string; dur?: number }[])),
	);
	await cdp.send("Tracing.start", {
		traceConfig: {
			includedCategories: [
				"devtools.timeline",
				"disabled-by-default-devtools.timeline.frame",
			],
		},
		transferMode: "ReportEvents",
	});
	await action();
	await new Promise<void>((resolve) => {
		cdp.once("Tracing.tracingComplete", () => resolve());
		void cdp.send("Tracing.end");
	});
	const count = (name: string) => events.filter((e) => e.name === name).length;
	return {
		begin: count("BeginFrame"),
		dropped: count("DroppedFrame"),
		drawn: count("DrawFrame"),
		longTasks: events.filter(
			(e) => e.name === "RunTask" && (e.dur ?? 0) > 100_000,
		).length,
		source: "cdp",
	};
};

export const traceFrames = (page: Page, action: () => Promise<void>) =>
	isChromium(page) ? cdpFrames(page, action) : rafFrames(page, action);

export const perfSession = async (page: Page): Promise<PerfSession> => {
	if (!isChromium(page)) return { cdp: null, page };
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Performance.enable");
	return { cdp, page };
};
