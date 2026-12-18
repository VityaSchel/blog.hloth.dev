import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const E2E = "tools/postkit/e2e";
const ROOTS = [
	"specs",
	"contracts",
	"gallery",
	"real-post",
	"serial",
	"helpers",
];
const SLEEP = /\bwaitForTimeout\s*\(/;
const strict =
	!process.argv.includes("--warn") && process.env.E2E_LINT_STRICT !== "0";

const walk = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory).flatMap((entry) => {
				const full = path.join(directory, entry);
				if (statSync(full).isDirectory()) return walk(full);
				return entry.endsWith(".ts") && !entry.startsWith("tmp-") ? [full] : [];
			})
		: [];

const findings = ROOTS.flatMap((root) =>
	walk(path.join(E2E, root)).flatMap((file) =>
		readFileSync(file, "utf8")
			.split("\n")
			.flatMap((line, index) =>
				SLEEP.test(line) ? [{ root, file, line: index + 1 }] : [],
			),
	),
);

for (const { file, line } of findings)
	console.warn(
		`${file}:${line}: waitForTimeout is a fixed sleep; wait on an app signal (waitForSaved, waitForRenders, syncSelection)`,
	);

const counts = ROOTS.map(
	(root) => `${root} ${findings.filter((item) => item.root === root).length}`,
).join(", ");
console.log(
	`lint:e2e: ${findings.length} fixed sleeps (${counts})${strict ? "" : ", warn-only"}`,
);
const QUARANTINE = path.join(E2E, "quarantine.json");
const FIELDS = ["id", "browser", "reason", "since", "expires", "owner"];
const today = new Date().toISOString().slice(0, 10);
const quarantined: Record<string, string>[] = existsSync(QUARANTINE)
	? JSON.parse(readFileSync(QUARANTINE, "utf8"))
	: [];
const quarantineErrors = [
	...(quarantined.length > 5
		? [`${quarantined.length} quarantine entries, at most 5`]
		: []),
	...quarantined.flatMap((entry) => [
		...FIELDS.filter((field) => !entry[field]).map(
			(field) => `${entry.id ?? "entry"}: missing ${field}`,
		),
		...(entry.expires < today
			? [`${entry.id}: quarantine expired on ${entry.expires}`]
			: []),
	]),
];
for (const error of quarantineErrors) console.warn(`${QUARANTINE}: ${error}`);
console.log(`lint:e2e: ${quarantined.length} quarantine entries`);
if (strict && (findings.length || quarantineErrors.length)) process.exit(1);
