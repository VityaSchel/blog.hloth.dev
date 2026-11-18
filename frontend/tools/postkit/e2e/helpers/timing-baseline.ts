import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GB_PER_WORKER, RESERVED_GB } from "./resources";
import {
	availableDropGb,
	loadRuns,
	pairedRatios,
	perWorkerGb,
	pooledProbe,
	round,
	runSummary,
	type Run,
} from "./timing-runs";

const ENGINES = ["chromium", "firefox"] as const;
const ASSUMED = { contentionFactor: 1.25, firefoxFactor: 1.15 };
const PLAN_MINUTES = {
	setup: 0.7,
	serialFirefox: 3.0,
	galleryChromium: 13.4,
	parallelFirefox: 47.4,
};

const projectGate = (chromium: number, firefox: number, factor: number) => {
	const scaled = factor / ASSUMED.firefoxFactor;
	return (workers: number) =>
		round(
			PLAN_MINUTES.setup +
				PLAN_MINUTES.serialFirefox * scaled +
				(chromium * PLAN_MINUTES.galleryChromium) / 4 +
				(firefox * PLAN_MINUTES.parallelFirefox * scaled) / workers,
			1,
		);
};

export const buildBaseline = (runs: Record<string, Run>) => {
	const pick = (set: string, engine: string, workers: number) =>
		runs[`${set}-${engine}-w${workers}`];
	const servers = ENGINES.map((engine) => {
		const one = pooledProbe(runs, engine, 1);
		const four = pooledProbe(runs, engine, 4);
		return {
			engine,
			runs: one.runs + four.runs,
			renderP95w1Ms: one.renderP95Ms,
			renderP95w4Ms: four.renderP95Ms,
			ratio: one.renderP95Ms ? round(four.renderP95Ms / one.renderP95Ms) : 0,
			readyP95w1Ms: one.readyP95Ms,
			readyP95w4Ms: four.readyP95Ms,
			foreignWatchEvents: four.foreign,
		};
	});
	const contention = ENGINES.map((engine) => ({
		engine,
		legacy: pairedRatios(pick("legacy", engine, 4), pick("legacy", engine, 1)),
		probe: pairedRatios(pick("probe", engine, 4), pick("probe", engine, 1)),
	}));
	const firefoxFactor = [1, 4].map((workers) => ({
		workers,
		legacy: pairedRatios(
			pick("legacy", "firefox", workers),
			pick("legacy", "chromium", workers),
		),
		probe: pairedRatios(
			pick("probe", "firefox", workers),
			pick("probe", "chromium", workers),
		),
	}));
	const memoryAt4 = (engine: string) => {
		const four = Object.entries(runs)
			.filter(([name]) => name.endsWith(`-${engine}-w4`))
			.map(([, run]) => run);
		return {
			engine,
			runs: four.length,
			rssPerWorkerGb: Math.max(...four.map(perWorkerGb)),
			availableDropPerWorkerGb: round(
				Math.max(...four.map(availableDropGb)) / 4,
			),
			peakMb: pick("legacy", engine, 4)?.memory.peakMb,
		};
	};
	const memory = ENGINES.map(memoryAt4);
	const firefoxMemory = memory.find((row) => row.engine === "firefox")!;
	const firefoxWorkers =
		firefoxMemory.availableDropPerWorkerGb <= GB_PER_WORKER ? 4 : 3;
	const wall = (engine: string, workers: number) =>
		pick("legacy", engine, workers)?.wallMs ?? 0;
	const factorOf = (engine: string) =>
		contention.find((row) => row.engine === engine)!.legacy.medianRatio;
	const measuredFirefox = firefoxFactor[1]!.legacy.medianRatio;
	const gate = projectGate(
		factorOf("chromium"),
		factorOf("firefox"),
		measuredFirefox,
	);
	return {
		measuredAt: new Date().toISOString().slice(0, 10),
		host: "macOS, 16 GB RAM, Apple silicon, other agent sessions running (load average in runs.*.loadAtStart)",
		sets: {
			probe:
				"specs/worker-probe.e2e.ts, 16 tests x 3 open-type-save cycles on drafts/w<k>-e2e (E2E_PROBE=1); probe and probeB are repeats, pooled for the server decision",
			legacy:
				"the 10 complaint specs plus smoke and firefox-selection-paint on per-worker slugs (E2E_ISOLATE=1)",
		},
		rule: {
			servers:
				"two servers when the 4-worker render p95 exceeds 2x the 1-worker p95 in either engine",
			firefoxWorkers: `4 when the largest drop in vm_stat available memory during a 4-worker Firefox run, server included, divided by 4 stays within the guard's ${GB_PER_WORKER} GB per worker, else 3; summed RSS is reported but counts pages shared between Firefox processes more than once`,
			contentionFactor:
				"median per-test ratio of 4-worker to 1-worker time on the same passed legacy tests",
			firefoxFactor:
				"median per-test ratio of Firefox to Chromium time on the same passed legacy tests at 4 workers",
			projectedGate:
				"01-testing §10.5 minutes with the measured factors in place of 1.25 and 1.15",
		},
		decision: {
			servers: servers.some((row) => row.ratio > 2) ? 2 : 1,
			firefoxWorkers,
			contentionFactor: Object.fromEntries(
				ENGINES.map((engine) => [engine, factorOf(engine)]),
			),
			firefoxFactor: measuredFirefox,
			replaces: ASSUMED,
			projectedGateMin: { assumed: 22.7, measured: gate(firefoxWorkers) },
		},
		servers,
		contention,
		firefoxFactor,
		memory: {
			gbPerWorkerBudget: GB_PER_WORKER,
			reservedGb: RESERVED_GB,
			at4Workers: memory,
		},
		firefoxWall: {
			w1S: round(wall("firefox", 1) / 1000, 1),
			w3S: round(wall("firefox", 3) / 1000, 1),
			w4S: round(wall("firefox", 4) / 1000, 1),
		},
		runs: Object.fromEntries(
			Object.entries(runs).map(([name, run]) => [name, runSummary(run)]),
		),
	};
};

if (import.meta.main) {
	const directory = process.argv[2];
	if (!directory) throw new Error("usage: timing-baseline.ts <runs directory>");
	const target = path.join(
		path.dirname(fileURLToPath(import.meta.url)),
		"timing-baseline.json",
	);
	const baseline = buildBaseline(loadRuns(directory));
	writeFileSync(target, `${JSON.stringify(baseline, null, "\t")}\n`);
	console.log(JSON.stringify(baseline.decision));
}
