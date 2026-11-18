import { existsSync, readFileSync } from "node:fs";
import type {
	JSONReport,
	JSONReportSpec,
	JSONReportSuite,
	JSONReportTestResult,
} from "@playwright/test/reporter";
import type { PlannedStory } from "blog.hloth.dev-editor/src/gallery/registry.ts";

export const BURN_IN = 5;

const specsOf = (suite: JSONReportSuite): JSONReportSpec[] => [
	...suite.specs,
	...(suite.suites ?? []).flatMap(specsOf),
];

export const readReport = (file: string): JSONReport | null =>
	existsSync(file)
		? (JSON.parse(readFileSync(file, "utf8")) as JSONReport)
		: null;

export const storyTitles = (story: PlannedStory, state?: string) =>
	story.kind === "view"
		? [`${story.id} @view`]
		: story.states
				.filter((entry) => !state || entry.name === state)
				.map((entry) => `${story.id} › ${entry.name}`);

export const galleryResults = (report: JSONReport, titles: string[]) => {
	const results: JSONReportTestResult[] = [];
	for (const spec of report.suites.flatMap(specsOf))
		if (titles.includes(spec.title))
			for (const entry of spec.tests)
				if (entry.projectName === "gallery") results.push(...entry.results);
	return results;
};

const annotationsOf = (result: JSONReportTestResult) =>
	(
		result as JSONReportTestResult & {
			annotations?: { type: string; description?: string }[];
		}
	).annotations ?? [];

export const burnInProblems = (
	results: JSONReportTestResult[],
	files: { relative: string; sha256: string }[],
) => {
	const problems: string[] = [];
	const proven = new Map<string, number>();
	const failed = results.filter((result) => result.status !== "passed");
	if (failed.length)
		problems.push(`${failed.length} of ${results.length} runs did not pass`);
	const passed = results.filter((result) => result.status === "passed");
	if (passed.length < BURN_IN)
		problems.push(
			`${passed.length} passing runs, the burn-in needs ${BURN_IN} (--repeat-each ${BURN_IN})`,
		);
	for (const { relative, sha256 } of files) {
		const count = passed.filter((result) =>
			annotationsOf(result).some(
				(note) =>
					note.type === "golden" &&
					note.description === `${relative} ${sha256}`,
			),
		).length;
		proven.set(relative, count);
		if (count < BURN_IN)
			problems.push(
				`${relative}: ${count} passing runs compared against the file on disk, ${BURN_IN} needed`,
			);
	}
	return { problems, proven };
};
