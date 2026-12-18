import type { Page } from "@playwright/test";

export type FrameStats = {
	begin: number;
	dropped: number;
	drawn: number;
	longTasks: number;
	source: "cdp" | "raf";
	frameP95?: number;
	worstFrame?: number;
	eventP95?: number;
	events?: number;
};

type Recorder = { stop: () => FrameStats };

declare global {
	interface Window {
		__frameRecorder?: Recorder;
	}
}

const LONG_TASK_MS = 100;

const startRecorder = (longTaskMs: number) => {
	const stamps: number[] = [];
	const events: number[] = [];
	const tasks: number[] = [];
	let running = true;
	const tick = (now: number) => {
		stamps.push(now);
		if (running) requestAnimationFrame(tick);
	};
	requestAnimationFrame(tick);
	const supported = PerformanceObserver.supportedEntryTypes;
	const observers = [
		...(supported.includes("event")
			? [
					[
						"event",
						(entry: PerformanceEntry) => events.push(entry.duration),
					] as const,
				]
			: []),
		...(supported.includes("longtask")
			? [
					[
						"longtask",
						(entry: PerformanceEntry) => tasks.push(entry.duration),
					] as const,
				]
			: []),
	].map(([type, record]) => {
		const observer = new PerformanceObserver((list) =>
			list.getEntries().forEach(record),
		);
		observer.observe({
			type,
			durationThreshold: 16,
		} as PerformanceObserverInit);
		return { type, observer };
	});
	const percentile = (values: number[], share: number) => {
		const sorted = [...values].sort((a, b) => a - b);
		return (
			sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ??
			0
		);
	};
	const stop = () => {
		running = false;
		for (const { observer } of observers) observer.disconnect();
		const gaps = stamps.slice(1).map((stamp, index) => stamp - stamps[index]);
		const interval = Math.max(percentile(gaps, 0.25), 1000 / 240);
		const dropped = gaps.reduce(
			(sum, gap) => sum + Math.max(0, Math.round(gap / interval) - 1),
			0,
		);
		const longGaps = gaps.filter((gap) => gap > longTaskMs).length;
		const round = (value: number) => Math.round(value * 10) / 10;
		return {
			begin: stamps.length + dropped,
			dropped,
			drawn: stamps.length,
			longTasks: observers.some(({ type }) => type === "longtask")
				? tasks.filter((duration) => duration > longTaskMs).length
				: longGaps,
			source: "raf" as const,
			frameP95: round(percentile(gaps, 0.95)),
			worstFrame: round(Math.max(0, ...gaps)),
			eventP95: round(percentile(events, 0.95)),
			events: events.length,
		};
	};
	window.__frameRecorder = { stop };
};

export const rafFrames = async (
	page: Page,
	action: () => Promise<void>,
): Promise<FrameStats> => {
	await page.evaluate(startRecorder, LONG_TASK_MS);
	await action();
	return page.evaluate(() => window.__frameRecorder!.stop());
};
