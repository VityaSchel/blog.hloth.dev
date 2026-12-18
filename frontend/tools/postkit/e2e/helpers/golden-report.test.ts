import { expect, test } from "bun:test";
import type { JSONReportTestResult } from "@playwright/test/reporter";
import { burnInProblems } from "./golden-report";

const result = (status: string, sha = "abc") =>
	({
		status,
		annotations: [
			{ type: "golden", description: `menu/open.720.light.png ${sha}` },
		],
	}) as unknown as JSONReportTestResult;

const files = [{ relative: "menu/open.720.light.png", sha256: "abc" }];

test("five passes against the file on disk approve it", () => {
	const { problems, proven } = burnInProblems(
		Array.from({ length: 5 }, () => result("passed")),
		files,
	);
	expect(problems).toEqual([]);
	expect(proven.get("menu/open.720.light.png")).toBe(5);
});

test("a failure, too few passes or a changed file refuse", () => {
	const flaky = [
		...Array.from({ length: 5 }, () => result("passed")),
		result("failed"),
	];
	expect(burnInProblems(flaky, files).problems).toEqual([
		"1 of 6 runs did not pass",
	]);
	expect(burnInProblems([result("passed")], files).problems).toEqual([
		"1 passing runs, the burn-in needs 5 (--repeat-each 5)",
		"menu/open.720.light.png: 1 passing runs compared against the file on disk, 5 needed",
	]);
	const stale = Array.from({ length: 5 }, () => result("passed", "old"));
	expect(burnInProblems(stale, files).problems).toEqual([
		"menu/open.720.light.png: 0 passing runs compared against the file on disk, 5 needed",
	]);
});
