import { describe, expect, test } from "bun:test";
import {
	approveExpected,
	contractBurnIn,
	contractChanges,
	contractExpectedFiles,
	expectedDigest,
	unapprovedExpected,
} from "./contract-approval";
import type { Approved } from "./goldens";
import type { JSONReport } from "@playwright/test/reporter";

const FILE = "source-dialog.apply.mdx";
const empty = (): Approved => ({ version: 1, files: {} });

describe("contract expected files are approved by hash", () => {
	test("a contract's expected files are found by name and by reference", () => {
		expect(contractExpectedFiles("source-dialog")).toContain(FILE);
		expect(contractExpectedFiles("no-such-contract")).toEqual([]);
	});

	test("an unlisted or changed file is unapproved", () => {
		expect(unapprovedExpected([FILE], empty())).toEqual([FILE]);
		const stale = empty();
		stale.contracts = {
			[FILE]: { sha256: "0", approvedBy: "x", date: "2026-11-02", passes: 5 },
		};
		expect(unapprovedExpected([FILE], stale)).toEqual([FILE]);
		expect(contractChanges("source-dialog", stale)).toContain(FILE);
	});

	test("approving records the digest, and a gone file is pruned", () => {
		const approved = empty();
		approved.contracts = {
			"source-dialog.gone.mdx": {
				sha256: "1",
				approvedBy: "x",
				date: "2026-11-01",
				passes: 5,
			},
		};
		approveExpected(approved, [FILE], {
			approvedBy: "verifier",
			date: "2026-11-02",
			passes: 5,
		});
		expect(approved.contracts[FILE]?.sha256).toBe(expectedDigest(FILE));
		expect(approved.contracts["source-dialog.gone.mdx"]).toBeUndefined();
		expect(unapprovedExpected([FILE], approved)).toEqual([]);
		expect(contractChanges("source-dialog", approved)).toEqual([]);
	});
});

type Run = { status: string; expected?: string };
const report = (tests: Record<string, Run[]>) =>
	({
		suites: [
			{
				specs: Object.entries(tests).map(([title, runs]) => ({
					title,
					tests: runs.map((run) => ({
						projectName: "contracts",
						expectedStatus: run.expected ?? "passed",
						results: [{ status: run.status }],
					})),
				})),
			},
		],
	}) as unknown as JSONReport;

describe("contract burn-in", () => {
	const five = (run: Run) => Array.from({ length: 5 }, () => run);

	test("quarantined (skipped) runs count neither as passes nor as failures", () => {
		const result = contractBurnIn(
			report({
				"source-dialog · C9 bytes · Apply": five({ status: "passed" }),
				"source-dialog · C6 Escape restores": five({ status: "skipped" }),
			}),
			"source-dialog",
			5,
		);
		expect(result).toEqual({ problems: [], passes: 5 });
	});

	test("a known defect that fails as expected passes, an unexpected pass fails", () => {
		const known = { status: "failed", expected: "failed" };
		expect(
			contractBurnIn(
				report({ "source-dialog · C6 Escape restores": five(known) }),
				"source-dialog",
				5,
			).problems,
		).toEqual([]);
		const fixed = { status: "passed", expected: "failed" };
		expect(
			contractBurnIn(
				report({ "source-dialog · C6 Escape restores": five(fixed) }),
				"source-dialog",
				5,
			).problems,
		).toEqual([
			"5 contract run(s) of source-dialog did not pass",
			"source-dialog: 0 passing runs per test, the burn-in needs 5",
		]);
	});

	test("a failed run blocks, and only skips gives no results", () => {
		const runs = [...five({ status: "passed" }).slice(1), { status: "failed" }];
		expect(
			contractBurnIn(report({ "a · C1 opens by mouse": runs }), "a", 5)
				.problems,
		).toEqual([
			"1 contract run(s) of a did not pass",
			"a: 4 passing runs per test, the burn-in needs 5",
		]);
		expect(
			contractBurnIn(
				report({ "a · C1 x": five({ status: "skipped" }) }),
				"a",
				5,
			).problems,
		).toEqual(["no contract results for a in the report"]);
	});
});
