import { test } from "@playwright/test";
import { loadavg } from "node:os";

export const PERF_LOAD = 16;
export const PERF_RUNS = 3;
const WAIT_MS = Number(process.env.E2E_PERF_WAIT_MS ?? 300_000);
const POLL_MS = 10_000;

let busyAfterWait = false;

export type PerfConditions = {
	load: number;
	waitedMs: number;
	conclusive: boolean;
};

export const quietMachine = async (): Promise<PerfConditions> => {
	const started = Date.now();
	while (
		!busyAfterWait &&
		loadavg()[0] > PERF_LOAD &&
		Date.now() - started < WAIT_MS
	)
		await new Promise((resolve) => setTimeout(resolve, POLL_MS));
	const load = Math.round(loadavg()[0] * 10) / 10;
	const conclusive = load <= PERF_LOAD;
	if (!conclusive) busyAfterWait = true;
	return { load, waitedMs: Date.now() - started, conclusive };
};

export const medianRun = async <T>(
	measure: () => Promise<T>,
	key: (value: T) => number,
	runs = PERF_RUNS,
) => {
	const values: T[] = [];
	for (let run = 0; run < runs; run += 1) values.push(await measure());
	const sorted = [...values].sort((a, b) => key(a) - key(b));
	return { median: sorted[Math.floor(sorted.length / 2)], runs: values };
};

export const recordPerf = (
	name: string,
	stats: unknown,
	conditions: PerfConditions,
) => {
	const info = test.info();
	const engine = info.project.use.browserName ?? "chromium";
	info.annotations.push({
		type: "perf",
		description: JSON.stringify({ name, engine, ...conditions, stats }),
	});
	console.log(`[perf] ${name} · ${engine} · load ${conditions.load}`, stats);
	if (!conditions.conclusive)
		info.annotations.push({
			type: "inconclusive",
			description: `load ${conditions.load} stayed above ${PERF_LOAD} for ${Math.round(conditions.waitedMs / 1000)} s; ${name} was measured and recorded, its budget is not asserted`,
		});
	return conditions.conclusive;
};
