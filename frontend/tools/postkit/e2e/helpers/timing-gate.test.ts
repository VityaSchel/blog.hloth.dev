import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gateLabel, recordGate, type GateRecord } from "./timing-gate";
import { byProject, type TimedTest } from "./timing-summary";

const timed = (
	project: string,
	startMs: number,
	durationMs: number,
	status = "passed",
): TimedTest => ({
	file: "a.e2e.ts",
	title: `${project} ${startMs}`,
	project,
	status,
	retry: 0,
	parallelIndex: 0,
	durationMs,
	startMs,
	engine: project === "legacy" ? "chromium" : "firefox",
});

const record = (label: string): GateRecord => ({
	label,
	startedAt: "2026-11-02T12:00:00.000Z",
	status: "passed",
	workers: 1,
	wallS: 10,
	guard: { available: 4, load: 12 },
	memory: { peakTotalMb: 2000, minAvailableGb: 3 },
	projects: {},
});

describe("gate timings", () => {
	test("per-project wall spans first start to last end, sum adds durations", () => {
		const projects = byProject([
			timed("legacy", 1000, 2000),
			timed("legacy", 5000, 1000, "flaky"),
			timed("real-post", 10_000, 4000),
		]);
		expect(projects.legacy).toEqual({
			engine: "chromium",
			tests: 2,
			statuses: { passed: 1, flaky: 1 },
			sumS: 3,
			wallS: 5,
		});
		expect(projects["real-post"]).toMatchObject({
			engine: "firefox",
			wallS: 4,
			sumS: 4,
		});
	});

	test("records append to the durable file instead of replacing it", () => {
		const directory = mkdtempSync(path.join(tmpdir(), "gate-timings-"));
		const file = path.join(directory, "gate-timings.json");
		try {
			recordGate(record("first"), file);
			recordGate(record("second"), file);
			const stored = JSON.parse(readFileSync(file, "utf8"));
			expect(stored.map((entry: GateRecord) => entry.label)).toEqual([
				"first",
				"second",
			]);
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});

	test("the label defaults to the gate date", () => {
		const saved = process.env.E2E_GATE_LABEL;
		delete process.env.E2E_GATE_LABEL;
		expect(gateLabel("2026-11-02T12:00:00.000Z")).toBe("gate-2026-11-02");
		process.env.E2E_GATE_LABEL = "phaseC";
		expect(gateLabel("2026-11-02T12:00:00.000Z")).toBe("phaseC");
		if (saved === undefined) delete process.env.E2E_GATE_LABEL;
		else process.env.E2E_GATE_LABEL = saved;
	});
});
