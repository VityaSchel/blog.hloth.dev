import { existsSync } from "node:fs";
import path from "node:path";
import {
	expectedGoldens,
	galleryPlan,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import {
	GOLDENS,
	goldenState,
	keepApprovedCopy,
	readApproved,
	reportFile,
	writeApproved,
} from "./goldens";
import {
	BURN_IN,
	burnInProblems,
	galleryResults,
	readReport,
	storyTitles,
} from "./golden-report";
import {
	approveExpected,
	contractBurnIn,
	contractChanges,
	contractExpectedFiles,
	hasContract,
	unapprovedExpected,
} from "./contract-approval";
import { parseApproveArgs, resolveTargets } from "./approve-targets";

const fail = (message: string): never => {
	console.error(`goldens:approve: ${message}`);
	process.exit(1);
};
const parsed = parseApproveArgs(process.argv.slice(2));
const { label, targets } = parsed.ok ? parsed : fail(parsed.problem);

const approvedBefore = readApproved();
const contractOnly = targets.filter(
	(target) =>
		!galleryPlan().some((story) => story.id === target) && hasContract(target),
);
const storyTargets = targets.filter((target) => !contractOnly.includes(target));
if (contractOnly.length && !label)
	fail(
		`${contractOnly.join(", ")}: contract expectations are approved by a verifier with --label <name>`,
	);

const { problems: refusals, resolved } = resolveTargets(
	galleryPlan(),
	storyTargets,
	label,
	(story) => contractChanges(story, approvedBefore).join(", "),
);
if (refusals.length) fail(refusals.join("\n  "));

const report =
	readReport(reportFile()) ??
	fail(`no JSON report at ${reportFile()}; run the burn-in first`);
const approved = approvedBefore;
const today = new Date().toISOString().slice(0, 10);

let problems = 0;
for (const { target, story, state } of resolved) {
	const files = expectedGoldens([story])
		.filter((file) => !state || path.basename(file).startsWith(`${state}.`))
		.map((relative) => {
			const { state: found, sha256 } = goldenState(
				path.join(GOLDENS, relative),
				approved,
			);
			if (found === "missing")
				fail(`${relative} does not exist; capture it first`);
			return { relative, sha256: sha256!, found };
		});
	const results = galleryResults(report, storyTitles(story, state));
	const { problems: issues, proven } = burnInProblems(results, files);
	if (issues.length) {
		problems += issues.length;
		console.error(`${target}:\n  ${issues.join("\n  ")}`);
		continue;
	}
	for (const file of files) {
		approved.files[file.relative] = {
			sha256: file.sha256,
			approvedBy: label ?? "author",
			date: today,
			passes: proven.get(file.relative) ?? 0,
		};
		await keepApprovedCopy(path.join(GOLDENS, file.relative), file.sha256);
		console.log(
			`${file.found === "approved" ? "kept" : "approved"} ${file.relative}`,
		);
	}
}
const contractNames = [
	...contractOnly,
	...resolved.flatMap(({ story, state }) =>
		!state && hasContract(story.id) ? [story.id] : [],
	),
];
for (const name of contractNames) {
	const files = unapprovedExpected(contractExpectedFiles(name), approved);
	if (!files.length) continue;
	const burnIn = contractBurnIn(report, name, BURN_IN);
	if (burnIn.problems.length) {
		const message = `${name} contract files:\n  ${burnIn.problems.join("\n  ")}`;
		if (contractOnly.includes(name)) {
			problems += burnIn.problems.length;
			console.error(message);
		} else console.warn(`${message}\n  (not approved; the goldens are)`);
		continue;
	}
	approveExpected(approved, files, {
		approvedBy: label ?? "author",
		date: today,
		passes: burnIn.passes,
	});
	for (const file of files) console.log(`approved contracts/expected/${file}`);
}
if (problems)
	fail(
		`${problems} burn-in problem(s); nothing approved (${BURN_IN} passes needed)`,
	);
for (const relative of Object.keys(approved.files))
	if (!existsSync(path.join(GOLDENS, relative))) {
		delete approved.files[relative];
		console.log(`pruned ${relative} (the file is gone)`);
	}
await writeApproved(approved);
