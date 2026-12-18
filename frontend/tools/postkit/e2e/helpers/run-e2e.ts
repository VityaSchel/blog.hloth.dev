import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { repoRoot } from "./paths";
import { appliedWorkers, serversFor, workerGuard } from "./resources";
import { projectFlag, workersFlag } from "./run-args";
import { GATE_PROJECTS, projectEngines } from "./projects";

const here = path.dirname(fileURLToPath(import.meta.url));
const CONFIG = path.resolve(here, "../playwright.config.ts");
const BASELINE = path.join(here, "timing-baseline.json");
const PLAYWRIGHT = path.join(repoRoot, "node_modules/.bin/playwright");

const decidedServers = (): number =>
	JSON.parse(readFileSync(BASELINE, "utf8")).decision?.servers ?? 1;

const defaultProjects = () => {
	if (process.env.E2E_LIVE === "1") return ["live"];
	if (process.env.E2E_TMP === "1" && process.env.E2E_GATE !== "1")
		return ["tmp"];
	return GATE_PROJECTS;
};

const fail = (message: string) => {
	console.error(`[e2e] ${message}`);
	process.exit(2);
};

const parsed = workersFlag(process.argv.slice(2));
const { workers: asked } = parsed;
const { rest, projects: named } = projectFlag(
	parsed.rest,
	Object.keys(projectEngines),
);
if (rest.some((arg) => arg === "--browser" || arg.startsWith("--browser=")))
	fail(
		"--browser cannot be combined with projects; select with --project <name> (legacy, legacy-firefox, real-post, serial, tmp, tmp-chromium, ...)",
	);

const restart = process.env.E2E_RESTART === "1";
const projects = restart ? ["restart"] : (named ?? defaultProjects());
const projectArgs = restart ? [] : projects.map((name) => `--project=${name}`);
const guard = workerGuard();
const requested = asked ?? Number(process.env.E2E_WORKERS ?? 1);
const workers = restart ? 1 : appliedWorkers(requested, guard.allowed);
const servers = restart ? 1 : serversFor(workers, decidedServers());
const deps = rest.includes("--no-deps")
	? []
	: projects.includes("serial")
		? GATE_PROJECTS
		: [];
const engines = [
	...new Set(
		[...projects, ...deps].map((name) => projectEngines[name] ?? "chromium"),
	),
];

const child = spawn(
	PLAYWRIGHT,
	["test", "-c", CONFIG, ...rest, ...projectArgs, "--workers", String(workers)],
	{
		stdio: "inherit",
		env: {
			...process.env,
			E2E_REQUESTED_WORKERS: String(requested),
			E2E_APPLIED_WORKERS: String(workers),
			E2E_GUARD_WORKERS: String(guard.allowed),
			E2E_SERVERS: String(servers),
			E2E_PROJECTS: projects.join(","),
			E2E_ENGINES: engines.join(","),
		},
	},
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.on(signal, () => child.kill(signal));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
