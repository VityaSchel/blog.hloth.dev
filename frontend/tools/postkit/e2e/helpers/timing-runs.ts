import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { percentile, type TimedTest } from "./timing-summary";

export type Run = {
	startedAt: string;
	status: string;
	engine: string;
	workers: number;
	wallMs: number;
	statuses: Record<string, number>;
	guard: { available: number; load: number };
	passed: { count: number; meanMs: number; p95Ms: number };
	memory: {
		peakTotalMb: number;
		peakMb: Record<string, number>;
		minAvailableGb: number;
	};
	probe?: {
		renderMs: { count: number; p50Ms: number; p95Ms: number };
		readyMs: { p95Ms: number };
		saveMs: { p95Ms: number };
		foreign: string[];
		extraNavigations: number;
	};
	tests: TimedTest[];
};

export const round = (value: number, digits = 2) =>
	Math.round(value * 10 ** digits) / 10 ** digits;

const median = (values: number[]) => round(percentile(values, 0.5));

export const loadRuns = (directory: string): Record<string, Run> =>
	Object.fromEntries(
		readdirSync(directory)
			.filter((name) => name.endsWith(".json"))
			.map((name) => [
				name.replace(/\.json$/, ""),
				JSON.parse(readFileSync(path.join(directory, name), "utf8")),
			]),
	);

const passedByTitle = (run: Run) =>
	new Map(
		run.tests
			.filter((test) => test.status === "passed")
			.map((test) => [`${test.file} › ${test.title}`, test.durationMs]),
	);

export const pairedRatios = (numerator?: Run, denominator?: Run) => {
	if (!numerator || !denominator)
		return { pairs: 0, medianRatio: 0, sumRatio: 0 };
	const base = passedByTitle(denominator);
	const pairs = [...passedByTitle(numerator)].flatMap(([title, ms]) => {
		const other = base.get(title);
		return other ? [[ms, other] as const] : [];
	});
	const sum = (pick: 0 | 1) =>
		pairs.reduce((total, pair) => total + pair[pick], 0);
	return {
		pairs: pairs.length,
		medianRatio: median(pairs.map(([a, b]) => a / b)),
		sumRatio: pairs.length ? round(sum(0) / sum(1)) : 0,
	};
};

export const perWorkerGb = (run?: Run) =>
	run
		? round(
				(run.memory.peakTotalMb - (run.memory.peakMb.server ?? 0)) /
					run.workers /
					1024,
			)
		: 0;

export const availableDropGb = (run?: Run) =>
	run ? round(run.guard.available - run.memory.minAvailableGb) : 0;

export const runSummary = (run: Run) => ({
	startedAt: run.startedAt,
	status: run.status,
	engine: run.engine,
	workers: run.workers,
	wallS: round(run.wallMs / 1000, 1),
	statuses: run.statuses,
	passedMeanMs: run.passed.meanMs,
	passedP95Ms: run.passed.p95Ms,
	availableGbAtStart: round(run.guard.available, 1),
	loadAtStart: round(run.guard.load, 1),
	peakTotalMb: run.memory.peakTotalMb,
	peakMb: run.memory.peakMb,
	minAvailableGb: run.memory.minAvailableGb,
	perWorkerGb: perWorkerGb(run),
	availableDropGb: availableDropGb(run),
	probe: run.probe && {
		renderP50Ms: run.probe.renderMs.p50Ms,
		renderP95Ms: run.probe.renderMs.p95Ms,
		renders: run.probe.renderMs.count,
		readyP95Ms: run.probe.readyMs.p95Ms,
		saveP95Ms: run.probe.saveMs.p95Ms,
		foreignWatchEvents: run.probe.foreign.length,
		extraNavigations: run.probe.extraNavigations,
	},
});

export const pooledProbe = (
	runs: Record<string, Run>,
	engine: string,
	workers: number,
) => {
	const pattern = new RegExp(`^probe[A-Z]?-${engine}-w${workers}$`);
	const matched = Object.entries(runs).filter(([name]) => pattern.test(name));
	const records = matched.flatMap(([, run]) =>
		run.tests.flatMap((test) => test.probe ?? []),
	);
	return {
		runs: matched.length,
		renderP95Ms: percentile(
			records.flatMap((record) => record.renderMs),
			0.95,
		),
		readyP95Ms: percentile(
			records.flatMap((record) => record.readyMs),
			0.95,
		),
		foreign: records.flatMap((record) => record.foreign).length,
	};
};
