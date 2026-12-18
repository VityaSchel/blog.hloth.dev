import { describe, expect, test } from "bun:test";
import {
	cachedProbe,
	combineSupportsJobs,
	doctorTools,
	gainMapToolDetail,
	listsJobsOption,
	probeTool,
	versionLineOf,
} from "./toolchain";

const captured = (name: string) =>
	Bun.file(
		new URL(`./fixtures/avifgainmaputil/${name}`, import.meta.url),
	).text();

const [help130, combine130, combine142] = await Promise.all(
	[
		"help-1.3.0.txt",
		"combine-help-1.3.0.txt",
		"combine-help-1.4.2-from-source.txt",
	].map(captured),
);

const gainMapStarts = (await probeTool("avifgainmaputil")).ok;

describe("avifgainmaputil combine --jobs probe", () => {
	test("the 1.3.0 combine help has no --jobs", () => {
		expect(listsJobsOption(combine130)).toBe(false);
	});

	test("the 1.4.2 combine help lists --jobs", () => {
		expect(listsJobsOption(combine142)).toBe(true);
	});

	test("only a standalone --jobs option counts", () => {
		expect(listsJobsOption("  --jobs-limit N")).toBe(false);
		expect(listsJobsOption("  -j JOBS, --jobs JOBS")).toBe(true);
		expect(listsJobsOption("[--jobs J]")).toBe(true);
	});

	test("the probe runs once per process", async () => {
		let calls = 0;
		const probe = cachedProbe(async () => ++calls > 0);
		await Promise.all([probe(), probe(), probe()]);
		expect(await probe()).toBe(true);
		expect(calls).toBe(1);
	});
});

describe("doctor avifgainmaputil line", () => {
	test("reports the version line and the combine threading", () => {
		expect(versionLineOf(help130)).toBe(
			"Version: 1.3.0 (aom [enc/dec]:v3.13.1)",
		);
		expect(gainMapToolDetail(help130, false)).toBe(
			"Version: 1.3.0 (aom [enc/dec]:v3.13.1)\ncombine: single-threaded (no --jobs)",
		);
		expect(gainMapToolDetail(help130, true)).toBe(
			"Version: 1.3.0 (aom [enc/dec]:v3.13.1)\ncombine: multithreaded (--jobs all)",
		);
	});

	test("falls back to the first line without a version", () => {
		expect(gainMapToolDetail("Tool\nusage", false).split("\n")[0]).toBe(
			"version unknown: Tool",
		);
	});

	test.skipIf(!gainMapStarts)(
		"[integration] doctor matches the installed avifgainmaputil",
		async () => {
			const status = (await doctorTools()).find(
				({ tool }) => tool === "avifgainmaputil",
			);
			const [version, threading] = status!.detail.split("\n");
			expect(version).toStartWith("Version: ");
			expect(threading).toBe(
				(await combineSupportsJobs())
					? "combine: multithreaded (--jobs all)"
					: "combine: single-threaded (no --jobs)",
			);
		},
		30_000,
	);
});
