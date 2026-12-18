import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { projectFlag, workersFlag } from "./run-args";
import { appliedWorkers, serversFor } from "./resources";
import { quarantineEntries, quarantineGrep } from "./quarantine-grep";
import { GATE_PROJECTS, projectEngines } from "./projects";

const forced = process.env.E2E_SERVERS;
afterEach(() => {
	if (forced === undefined) delete process.env.E2E_SERVERS;
	else process.env.E2E_SERVERS = forced;
});

describe("the e2e wrapper's arguments", () => {
	test("every spelling of --workers is taken out and parsed", () => {
		for (const args of [
			["a.e2e.ts", "--workers", "4"],
			["a.e2e.ts", "--workers=4"],
			["a.e2e.ts", "-j", "4"],
			["a.e2e.ts", "-j4"],
		])
			expect(workersFlag(args)).toEqual({ rest: ["a.e2e.ts"], workers: 4 });
		expect(workersFlag(["--project", "legacy"]).workers).toBeUndefined();
		expect(() => workersFlag(["--workers", "50%"])).toThrow();
	});

	test("--project takes known names, and file filters after it stay filters", () => {
		const known = Object.keys(projectEngines);
		expect(
			projectFlag(["x.e2e.ts", "--project", "legacy", "serial"], known),
		).toEqual({ rest: ["x.e2e.ts"], projects: ["legacy", "serial"] });
		expect(
			projectFlag(["--project", "legacy", "specs/smoke", "--no-deps"], known),
		).toEqual({ rest: ["specs/smoke", "--no-deps"], projects: ["legacy"] });
		expect(projectFlag(["--project=real-post,serial"], known).projects).toEqual(
			["real-post", "serial"],
		);
		expect(projectFlag(["--project", "nope"], known).projects).toEqual([
			"nope",
		]);
		expect(projectFlag(["x.e2e.ts"], known)).toEqual({
			rest: ["x.e2e.ts"],
			projects: null,
		});
	});
});

describe("the guard is the ceiling", () => {
	test("a CLI value above the guard runs at the guard", () => {
		expect(appliedWorkers(2, 1)).toBe(1);
		expect(appliedWorkers(4, 2)).toBe(2);
		expect(appliedWorkers(1, 4)).toBe(1);
		expect(appliedWorkers(3, 0)).toBe(1);
	});

	test("two servers only when decided, at 4 workers, with memory for the second", () => {
		delete process.env.E2E_SERVERS;
		expect(serversFor(4, 2, 9)).toBe(2);
		expect(serversFor(4, 2, 8.5)).toBe(1);
		expect(serversFor(2, 2, 16)).toBe(1);
		expect(serversFor(4, 1, 16)).toBe(1);
		process.env.E2E_SERVERS = "2";
		expect(serversFor(1, 1, 0)).toBe(2);
	});
});

const probePaths = (env: Record<string, string>) => {
	const script = `import { e2ePort, e2eRoot, baseRoot } from "./paths"; console.log(JSON.stringify({ port: e2ePort(), root: e2eRoot, base: baseRoot }));`;
	const result = spawnSync("bun", ["-e", script], {
		cwd: path.dirname(new URL(import.meta.url).pathname),
		env: {
			...process.env,
			E2E_PORT: "4631",
			POSTKIT_E2E_ROOT: "/tmp/pk-t",
			...env,
		},
		encoding: "utf8",
	});
	return JSON.parse(result.stdout);
};

describe("two-server mode maps a worker to its server", () => {
	test("odd workers use E2E_PORT + 1 and their own root, even workers the first", () => {
		const server = (index: string) =>
			probePaths({ E2E_SERVERS: "2", TEST_PARALLEL_INDEX: index });
		expect(server("1")).toEqual({
			port: 4632,
			root: "/tmp/pk-t-s1",
			base: "/tmp/pk-t",
		});
		expect(server("2")).toEqual({
			port: 4631,
			root: "/tmp/pk-t",
			base: "/tmp/pk-t",
		});
		expect(
			probePaths({ E2E_SERVERS: "1", TEST_PARALLEL_INDEX: "1" }).port,
		).toBe(4631);
	});
});

describe("projects", () => {
	test("the gate runs serial last and every project has an engine", () => {
		expect(GATE_PROJECTS.at(-1)).toBe("serial");
		for (const name of GATE_PROJECTS)
			expect(projectEngines[name]).toBeDefined();
	});

	test("every quarantine entry names the tests the quarantine project runs", () => {
		const entries = quarantineEntries();
		for (const entry of entries) expect(entry.tests?.length).toBeGreaterThan(0);
		const grep = quarantineGrep();
		expect(
			grep.test(
				"[quarantine] specs/real-post-quotes.e2e.ts real post · blockquotes a · every block",
			),
		).toBe(entries.some((entry) => entry.id === "firefox-quote-caret"));
	});
});
