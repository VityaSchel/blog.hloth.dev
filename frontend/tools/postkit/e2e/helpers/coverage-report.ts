import { CHECK_IDS, type Cell, type Contract } from "./contract-types";
import { coverageOf, knownDefectLines, planContract } from "./contract-plan";
import type { LoadedRows } from "./undo-rows";

const cellText = (cell: Cell) => {
	if (cell.state === "tests")
		return cell.names.length > 1 ? `✓ ${cell.names.length}` : "✓";
	if (cell.state === "na") return "na";
	return "**hole**";
};

export const matrixLines = (contracts: Contract[]) => {
	const header = `| Contract | Lane | Fixture | ${CHECK_IDS.join(" | ")} | Steps | Tests |`;
	const rule = `|${" --- |".repeat(CHECK_IDS.length + 5)}`;
	const rows = contracts.map((spec) => {
		const coverage = coverageOf(spec);
		const cells = CHECK_IDS.map((check) => cellText(coverage[check]));
		const steps = Object.keys(spec.steps ?? {}).length;
		return `| ${spec.component} | ${spec.owner} | ${spec.fixture} | ${cells.join(" | ")} | ${steps || ""} | ${planContract(spec).length} |`;
	});
	return [header, rule, ...rows];
};

export const naLines = (contracts: Contract[]) =>
	contracts.flatMap((spec) =>
		CHECK_IDS.flatMap((check) => {
			const cell = coverageOf(spec)[check];
			return cell.state === "na"
				? [`- ${spec.component} ${check}: na, ${cell.reason}`]
				: [];
		}),
	);

export const holeLines = (contracts: Contract[]) =>
	contracts.flatMap((spec) =>
		CHECK_IDS.flatMap((check) =>
			coverageOf(spec)[check].state === "hole"
				? [`- ${spec.component} ${check}: no declaration and no na reason`]
				: [],
		),
	);

export const rowLines = (loaded: LoadedRows[]) =>
	loaded.map((entry) => {
		if (entry.state === "absent")
			return `- undo-restores/${entry.file}.rows.ts: not written yet (no rows run)`;
		if (entry.state === "broken") return `- ${entry.problem}`;
		return `- undo-restores/${entry.file}.rows.ts: ${entry.rows.map((row) => row.name).join(", ") || "no rows"}`;
	});

export type CoverageReport = {
	contracts: Contract[];
	rows: LoadedRows[];
	errors: string[];
	warnings: string[];
	shortcuts: { required: number; pressed: number };
};

const section = (title: string, lines: string[], empty: string) => [
	`## ${title}`,
	"",
	...(lines.length ? lines : [empty]),
	"",
];

export const renderCoverage = (report: CoverageReport) =>
	[
		"# Contract coverage",
		"",
		`${report.contracts.length} contracts, ${report.contracts.reduce((sum, spec) => sum + planContract(spec).length, 0)} generated tests, ${report.shortcuts.pressed} of ${report.shortcuts.required} registry shortcuts in contracted scopes pressed.`,
		"",
		...matrixLines(report.contracts),
		"",
		...section("Not applicable", naLines(report.contracts), "None."),
		...section("Holes", holeLines(report.contracts), "None."),
		...section(
			"Known defects (expected failures; the test fails the gate once the defect is fixed or the date passes)",
			knownDefectLines(report.contracts),
			"None.",
		),
		...section("undo-restores rows", rowLines(report.rows), "None."),
		...section("Errors", report.errors, "None."),
		...section(
			"Warnings (warn-only until Phase E deletes the legacy files)",
			report.warnings,
			"None.",
		),
	].join("\n");
