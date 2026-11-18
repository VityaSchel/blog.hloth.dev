import { describe, expect, test } from "bun:test";
import { loadWorkers, memoryWorkers } from "./resources";
import { durationStats, percentile } from "./timing-summary";
import { pairedRatios, pooledProbe, type Run } from "./timing-runs";
import { scopeSlug } from "./paths";

const run = (tests: [string, number, number[]?][]): Run =>
	({
		tests: tests.map(([title, durationMs, renderMs]) => ({
			file: "a.e2e.ts",
			title,
			project: "",
			status: "passed",
			retry: 0,
			parallelIndex: 0,
			durationMs,
			probe: renderMs && {
				renderMs,
				readyMs: [100],
				saveMs: [50],
				foreign: [],
				navigations: 1,
			},
		})),
	}) as unknown as Run;

describe("resource guard", () => {
	test("memory workers reserve 3 GB and budget 1.2 GB each", () => {
		expect(memoryWorkers(7.8)).toBe(4);
		expect(memoryWorkers(7.7)).toBe(3);
		expect(memoryWorkers(3)).toBe(0);
	});

	test("load average steps from 4 to 2 to 1 workers", () => {
		expect(loadWorkers(16)).toBe(4);
		expect(loadWorkers(16.1)).toBe(2);
		expect(loadWorkers(32.1)).toBe(1);
	});
});

describe("timing summary", () => {
	test("percentile uses the nearest rank", () => {
		const values = Array.from({ length: 20 }, (_, index) => index + 1);
		expect(percentile(values, 0.95)).toBe(19);
		expect(percentile(values, 0.5)).toBe(10);
		expect(percentile([], 0.95)).toBe(0);
	});

	test("duration stats total and mean", () => {
		expect(durationStats([1000, 3000])).toMatchObject({
			count: 2,
			totalMs: 4000,
			meanMs: 2000,
			maxMs: 3000,
		});
	});

	test("paired ratios compare only tests that passed in both runs", () => {
		const firefox = run([
			["a", 1200],
			["b", 3000],
			["only firefox", 9000],
		]);
		const chromium = run([
			["a", 1000],
			["b", 2000],
		]);
		expect(pairedRatios(firefox, chromium)).toEqual({
			pairs: 2,
			medianRatio: 1.2,
			sumRatio: 1.4,
		});
		expect(pairedRatios(undefined, chromium).pairs).toBe(0);
	});

	test("probe repeats pool their render samples", () => {
		const runs = {
			"probe-firefox-w4": run([["a", 1, [10, 20]]]),
			"probeB-firefox-w4": run([["a", 1, [30, 40]]]),
			"probe-chromium-w4": run([["a", 1, [999]]]),
		};
		expect(pooledProbe(runs, "firefox", 4)).toEqual({
			runs: 2,
			renderP95Ms: 40,
			readyP95Ms: 100,
			foreign: 0,
		});
	});
});

test("worker slugs keep the drafts folder", () => {
	expect(scopeSlug("drafts/e2e", 2)).toBe("drafts/w2-e2e");
	expect(scopeSlug("drafts/markdown", 0)).toBe("drafts/w0-markdown");
});
