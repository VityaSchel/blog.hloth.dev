import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { scanSource, tally } from "./token-scan";

type Baseline = Record<string, Record<string, number>>;

const REPO = path.resolve(import.meta.dir, "../../../..");
const ROOTS = ["editor/src", "frontend/src/editor"];
const TOKEN_SHEET = "editor/src/styles/app.css";
const EXTENSIONS = new Set([".ts", ".svelte", ".astro", ".css"]);
const BASELINE = path.join(import.meta.dir, "tokens-baseline.json");

const walk = (directory: string): string[] =>
	readdirSync(path.join(REPO, directory)).flatMap((entry) => {
		const relative = path.posix.join(directory, entry);
		if (statSync(path.join(REPO, relative)).isDirectory())
			return entry === "node_modules" ? [] : walk(relative);
		return EXTENSIONS.has(path.extname(entry)) &&
			!entry.endsWith(".generated.ts") &&
			relative !== TOKEN_SHEET
			? [relative]
			: [];
	});

const readBaseline = (): Baseline => {
	try {
		return JSON.parse(readFileSync(BASELINE, "utf8"));
	} catch {
		return {};
	}
};

const scanned = ROOTS.flatMap(walk).map((file) => ({
	file,
	findings: scanSource(file, readFileSync(path.join(REPO, file), "utf8")),
}));

if (process.argv.includes("--update")) {
	const next: Baseline = Object.fromEntries(
		scanned
			.filter(({ findings }) => findings.length)
			.map(({ file, findings }) => [file, tally(findings)]),
	);
	writeFileSync(BASELINE, `${JSON.stringify(next, null, "\t")}\n`);
	console.log(
		`token lint: baseline written for ${Object.keys(next).length} files`,
	);
	process.exit(0);
}

const baseline = readBaseline();
const failures: string[] = [];
let known = 0;
let stale = 0;

for (const { file, findings } of scanned) {
	const allowed = baseline[file] ?? {};
	const counts = tally(findings);
	for (const [key, count] of Object.entries(counts)) {
		const listed = allowed[key] ?? 0;
		known += Math.min(count, listed);
		if (count <= listed) continue;
		for (const finding of findings)
			if (`${finding.rule} ${finding.value}` === key)
				failures.push(
					`${file}:${finding.line}: ${finding.rule} ${finding.value}`,
				);
	}
	for (const [key, listed] of Object.entries(allowed))
		stale += Math.max(0, listed - (counts[key] ?? 0));
}

for (const failure of failures) console.error(failure);
const summary = `${known} known in the warn list, ${stale} fixed since it was written`;
if (failures.length) {
	console.error(
		`token lint: ${failures.length} values off the 00 §3 scale (${summary})`,
	);
	process.exit(1);
}
console.log(`token lint: no new values off the scale (${summary})`);
