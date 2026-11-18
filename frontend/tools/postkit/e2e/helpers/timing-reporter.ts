import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
	FullConfig,
	FullResult,
	Reporter,
	Suite,
	TestCase,
	TestResult,
} from "@playwright/test/reporter";
import { startSampler } from "./process-memory";
import { workerGuard } from "./resources";
import { gateLabel, recordGate } from "./timing-gate";
import {
	byFile,
	byProject,
	durationStats,
	memoryStats,
	probeStats,
	type TimedTest,
} from "./timing-summary";

const notesOf = (test: TestCase, result: TestResult, type: string) => {
	const seen = new Set<string>();
	return [...(result.annotations ?? []), ...test.annotations].filter(
		(annotation) =>
			annotation.type === type &&
			!seen.has(annotation.description ?? "") &&
			Boolean(seen.add(annotation.description ?? "")),
	);
};

const perfOf = (test: TestCase, result: TestResult) => {
	const notes = notesOf(test, result, "perf");
	return notes.length
		? notes.map((note) => JSON.parse(note.description ?? "null"))
		: undefined;
};

const probeOf = (test: TestCase, result: TestResult) => {
	const [note] = notesOf(test, result, "probe");
	return note?.description ? JSON.parse(note.description) : undefined;
};

export default class TimingReporter implements Reporter {
	private config?: FullConfig;
	private started = Date.now();
	private tests: TimedTest[] = [];
	private planned = 0;
	private sampler = startSampler();
	private guard = workerGuard();

	onBegin(config: FullConfig, suite: Suite) {
		this.config = config;
		this.started = Date.now();
		this.planned = suite.allTests().length;
	}

	onTestEnd(test: TestCase, result: TestResult) {
		const root = this.config?.rootDir ?? "";
		this.tests.push({
			file: path.relative(root, test.location.file),
			title: test.titlePath().slice(3).join(" › "),
			project: test.parent.project()?.name ?? "",
			status: result.status,
			retry: result.retry,
			parallelIndex: result.parallelIndex,
			durationMs: result.duration,
			startMs: result.startTime.getTime(),
			engine: test.parent.project()?.use.browserName ?? "chromium",
			probe: probeOf(test, result),
			perf: perfOf(test, result),
		});
	}

	onEnd(result: FullResult) {
		this.sampler.stop();
		const config = this.config;
		if (!config || !this.tests.length) return;
		const project = config.projects[0];
		const outputDir = project?.outputDir ?? config.rootDir;
		const passed = this.tests.filter((test) => test.status === "passed");
		const record = {
			startedAt: new Date(this.started).toISOString(),
			status: result.status,
			engine: [...new Set(this.tests.map((test) => test.engine))].join("+"),
			projects: [...new Set(this.tests.map((test) => test.project))],
			workers: config.workers,
			planned: this.planned,
			wallMs: Date.now() - this.started,
			runMs: result.duration,
			guard: this.guard,
			passed: durationStats(passed.map((test) => test.durationMs)),
			all: durationStats(this.tests.map((test) => test.durationMs)),
			statuses: Object.fromEntries(
				[...new Set(this.tests.map((test) => test.status))].map((status) => [
					status,
					this.tests.filter((test) => test.status === status).length,
				]),
			),
			memory: memoryStats(this.sampler.samples),
			probe: probeStats(this.tests),
			perf: this.tests.filter((test) => test.perf),
			byProject: byProject(this.tests),
			files: byFile(this.tests),
			slowest: [...this.tests]
				.sort((a, b) => b.durationMs - a.durationMs)
				.slice(0, 20),
			tests: this.tests,
		};
		mkdirSync(outputDir, { recursive: true });
		const file = path.join(outputDir, "timing.json");
		writeFileSync(file, `${JSON.stringify(record, null, "\t")}\n`);
		if (process.env.E2E_GATE === "1")
			console.log(
				`[e2e] gate timings ${recordGate({
					label: gateLabel(record.startedAt),
					startedAt: record.startedAt,
					status: record.status,
					workers: record.workers,
					wallS: Math.round(record.wallMs / 100) / 10,
					guard: { available: this.guard.available, load: this.guard.load },
					memory: {
						peakTotalMb: record.memory.peakTotalMb,
						minAvailableGb: record.memory.minAvailableGb,
					},
					projects: record.byProject,
				})}`,
			);
		console.log(
			`[e2e] timing ${file} · ${record.engine} · ${record.workers} workers · ${Math.round(record.wallMs / 1000)}s · peak ${Math.round(record.memory.peakTotalMb)} MB`,
		);
	}

	printsToStdio() {
		return false;
	}
}
