import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { galleryPlan } from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { ariaOnlyShare, budgetProblems, MB } from "./golden-budget";
import { GOLDENS, readApproved } from "../e2e/helpers/goldens";

const walk = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory).flatMap((entry) => {
				const full = path.join(directory, entry);
				return statSync(full).isDirectory() ? walk(full) : [full];
			})
		: [];

const files = walk(GOLDENS)
	.filter((file) => /\.(png|aria\.yml)$/.test(file))
	.map((file) => ({
		relative: path.relative(GOLDENS, file).split(path.sep).join("/"),
		bytes: statSync(file).size,
	}));
const plan = galleryPlan();
const { problems, total } = budgetProblems(files, plan);
const approved = readApproved();
const stale = Object.keys(approved.files).filter(
	(relative) => !files.some((file) => file.relative === relative),
);

for (const problem of problems) console.error(`lint:goldens: ${problem}`);
for (const relative of stale)
	console.warn(`lint:goldens: approved.json lists ${relative}, which is gone`);
const waivers = plan.flatMap((story) => [
	...Object.entries(story.waive).map(
		([rule, reason]) => `${story.id} ${rule}: ${reason}`,
	),
	...story.states.flatMap((state) =>
		Object.entries(state.waive ?? {}).map(
			([rule, reason]) => `${story.id}/${state.name} ${rule}: ${reason}`,
		),
	),
]);
for (const waiver of waivers) console.log(`lint:goldens: waived ${waiver}`);
const shares = ariaOnlyShare(plan)
	.filter((entry) => entry.states)
	.map(
		(entry) =>
			`${entry.group} ${Math.round(entry.share * 100)}% ariaOnly of ${entry.states} (target ${entry.target * 100}%)`,
	)
	.join(", ");
console.log(
	`lint:goldens: ${files.filter((file) => file.relative.endsWith(".png")).length} PNGs, ${(total / MB).toFixed(2)} MB of 36 MB · ${shares || "no states"} · ${waivers.length} invariant waiver(s)`,
);
if (problems.length) process.exit(1);
