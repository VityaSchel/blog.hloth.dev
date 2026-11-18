import type { MemoryRole, MemorySample } from "./process-memory";
import type { ProbeRecord } from "./worker-probe";

export type TimedTest = {
	file: string;
	title: string;
	project: string;
	status: string;
	retry: number;
	parallelIndex: number;
	durationMs: number;
	startMs?: number;
	engine?: string;
	probe?: ProbeRecord;
	perf?: unknown[];
};

export const percentile = (values: number[], fraction: number) => {
	if (!values.length) return 0;
	const sorted = [...values].sort((a, b) => a - b);
	const rank = Math.min(
		sorted.length - 1,
		Math.ceil(fraction * sorted.length) - 1,
	);
	return sorted[Math.max(0, rank)]!;
};

const round = (value: number, digits = 0) => {
	const scale = 10 ** digits;
	return Math.round(value * scale) / scale;
};

export const durationStats = (values: number[]) => ({
	count: values.length,
	totalMs: round(values.reduce((sum, value) => sum + value, 0)),
	meanMs: round(
		values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0,
	),
	p50Ms: round(percentile(values, 0.5)),
	p95Ms: round(percentile(values, 0.95)),
	maxMs: round(Math.max(0, ...values)),
});

export const byFile = (tests: TimedTest[]) => {
	const groups = new Map<string, number[]>();
	for (const test of tests)
		groups.set(test.file, [...(groups.get(test.file) ?? []), test.durationMs]);
	return Object.fromEntries(
		[...groups].map(([file, values]) => [file, durationStats(values)]),
	);
};

const ROLES: MemoryRole[] = ["browser", "server", "worker", "other"];

export const memoryStats = (samples: MemorySample[]) => {
	const totals = samples.map((sample) =>
		ROLES.reduce((sum, role) => sum + sample.mb[role], 0),
	);
	const peak = (pick: (sample: MemorySample) => number) =>
		round(Math.max(0, ...samples.map(pick)));
	const mean = (values: number[]) =>
		round(
			values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0,
		);
	return {
		samples: samples.length,
		peakTotalMb: round(Math.max(0, ...totals)),
		meanTotalMb: mean(totals),
		peakMb: Object.fromEntries(
			ROLES.map((role) => [role, peak((sample) => sample.mb[role])]),
		),
		meanBrowserMb: mean(samples.map((sample) => sample.mb.browser)),
		minAvailableGb: round(
			Math.min(...samples.map((sample) => sample.availableGb), Infinity),
			2,
		),
	};
};

export const probeStats = (tests: TimedTest[]) => {
	const records = tests.flatMap((test) => (test.probe ? [test.probe] : []));
	if (!records.length) return undefined;
	const all = (pick: (record: ProbeRecord) => number[]) =>
		records.flatMap(pick);
	return {
		tests: records.length,
		renderMs: durationStats(all((record) => record.renderMs)),
		readyMs: durationStats(all((record) => record.readyMs)),
		saveMs: durationStats(all((record) => record.saveMs)),
		foreign: records.flatMap((record) => record.foreign),
		extraNavigations: records.reduce(
			(sum, record) => sum + record.navigations - record.readyMs.length,
			0,
		),
	};
};

export const byProject = (tests: TimedTest[]) => {
	const groups = new Map<string, TimedTest[]>();
	for (const test of tests)
		groups.set(test.project, [...(groups.get(test.project) ?? []), test]);
	return Object.fromEntries(
		[...groups].map(([project, group]) => {
			const starts = group.map((test) => test.startMs ?? 0);
			const ends = group.map((test) => (test.startMs ?? 0) + test.durationMs);
			const statuses: Record<string, number> = {};
			for (const test of group)
				statuses[test.status] = (statuses[test.status] ?? 0) + 1;
			return [
				project,
				{
					engine: group[0]?.engine ?? "chromium",
					tests: group.length,
					statuses,
					sumS: round(
						group.reduce((sum, test) => sum + test.durationMs, 0) / 1000,
						1,
					),
					wallS: round((Math.max(...ends) - Math.min(...starts)) / 1000, 1),
				},
			];
		}),
	);
};
