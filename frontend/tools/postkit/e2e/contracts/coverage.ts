import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { registry } from "blog.hloth.dev-editor/src/commands/registry.ts";
import {
	galleryPlan,
	stories,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { budgetProblems } from "../../lint/golden-budget";
import { GOLDENS } from "../helpers/goldens";
import { CONTRACTS } from "../helpers/contract-approval";
import { frontendRoot, repoRoot } from "../helpers/paths";
import { loadRows, ROW_FILES } from "../helpers/undo-rows";
import {
	holeLines,
	matrixLines,
	renderCoverage,
} from "../helpers/coverage-report";
import {
	knownDefectLines,
	knownDefectProblems,
	pressedIds,
	pressedInSource,
} from "../helpers/contract-plan";
import type { Contract } from "../helpers/contract-types";

const walk = (directory: string, keep: (file: string) => boolean): string[] =>
	existsSync(directory)
		? readdirSync(directory).flatMap((entry) => {
				const full = path.join(directory, entry);
				return statSync(full).isDirectory()
					? walk(full, keep)
					: keep(full)
						? [full]
						: [];
			})
		: [];

const SHELL = "undo-restores.contract.ts";
const contractFiles = readdirSync(CONTRACTS)
	.filter((file) => file.endsWith(".contract.ts") && file !== SHELL)
	.sort();

globalThis.__contractCollector = [];
for (const file of contractFiles)
	await import(pathToFileURL(path.join(CONTRACTS, file)).href);
const contracts: Contract[] = globalThis.__contractCollector;
globalThis.__contractCollector = undefined;
const rows = await Promise.all(ROW_FILES.map(loadRows));

const errors: string[] = [];
const warnings: string[] = [];

const goldenFiles = walk(GOLDENS, (file) =>
	/\.(png|aria\.yml)$/.test(file),
).map((file) => ({
	relative: path.relative(GOLDENS, file).split(path.sep).join("/"),
	bytes: statSync(file).size,
}));
errors.push(
	...budgetProblems(goldenFiles, galleryPlan()).problems.filter((problem) =>
		/: (orphan|hole),/.test(problem),
	),
);

for (const problem of rows.flatMap((entry) =>
	entry.state === "broken" ? [entry.problem] : [],
))
	errors.push(problem);

errors.push(...contracts.flatMap((spec) => knownDefectProblems(spec)));

const contractSources = walk(
	CONTRACTS,
	(file) =>
		file.endsWith(".ts") &&
		!file.endsWith(".test.ts") &&
		path.basename(file) !== SHELL,
).map((file) => readFileSync(file, "utf8"));
const scopes = new Set(contracts.flatMap((spec) => spec.scopes ?? []));
const pressed = new Set([
	...contracts.flatMap(pressedIds),
	...contractSources.flatMap(pressedInSource),
	...(rows.some((entry) => entry.state === "rows")
		? ["history.undo", "history.redo"]
		: []),
]);
const required = registry.filter((entry) =>
	entry.when.some((scope) => scopes.has(scope)),
);
for (const entry of required)
	if (!pressed.has(entry.id))
		errors.push(
			`registry shortcut ${entry.id} (${entry.keys.join(", ")}, scope ${entry.when.join(", ")}) is pressed by no contract`,
		);
for (const id of pressed)
	if (
		/^[a-z]+\.[A-Za-z0-9.]+$/.test(id) &&
		!registry.some((entry) => entry.id === id)
	)
		errors.push(`a contract presses ${id}, which the registry does not have`);

const storyDirectory = path.join(repoRoot, "editor/src/gallery/stories");
const storySources = walk(storyDirectory, (file) => file.endsWith(".ts"))
	.map((file) => readFileSync(file, "utf8"))
	.join("\n");
const components = ["ui", "header", "nodeviews"].flatMap((folder) =>
	walk(path.join(repoRoot, "editor/src", folder), (file) =>
		file.endsWith(".svelte"),
	),
);
for (const file of components)
	if (!storySources.includes(`/${path.basename(file)}`))
		warnings.push(`${path.relative(repoRoot, file)} is imported by no story`);
const contracted = new Set(contracts.map((spec) => spec.component));
for (const story of stories) {
	const link = story.contract ?? story.id;
	if (typeof link === "object") continue;
	if (!contracted.has(link))
		warnings.push(`story ${story.id} has no contract ${link} and no na record`);
}

const report = renderCoverage({
	contracts,
	rows,
	errors,
	warnings,
	shortcuts: {
		required: required.length,
		pressed: required.filter((entry) => pressed.has(entry.id)).length,
	},
});
const output = path.join(frontendRoot, "test-results/coverage.md");
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${report}\n`);

console.log(matrixLines(contracts).join("\n"));
for (const line of knownDefectLines(contracts))
	console.warn(`coverage: ${line.slice(2)}`);
for (const line of holeLines(contracts))
	console.warn(`coverage: hole ${line.slice(2)}`);
for (const warning of warnings)
	console.warn(`coverage: warn-only until Phase E: ${warning}`);
for (const error of errors) console.error(`coverage: ${error}`);
console.log(
	`coverage: ${contracts.length} contracts, ${errors.length} error(s), ${warnings.length} warn-only finding(s) (the story and component rules warn until Phase E deletes the legacy files); matrix in ${path.relative(frontendRoot, output)}`,
);
if (errors.length) process.exit(1);
