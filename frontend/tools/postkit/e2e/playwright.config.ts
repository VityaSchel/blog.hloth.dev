import { defineConfig, type PlaywrightTestConfig } from "@playwright/test";
import path from "node:path";
import { basePort, e2ePort, frontendRoot } from "./helpers/paths";
import { autoWorkers } from "./helpers/resources";
import { probeEnabled } from "./helpers/worker-slugs";
import { restartProjects, suiteProjects } from "./helpers/projects";

const gate = process.env.E2E_GATE === "1";
const restart = process.env.E2E_RESTART === "1";
const applied = Number(process.env.E2E_APPLIED_WORKERS ?? 0);

const use: PlaywrightTestConfig["use"] = {
	baseURL: `http://127.0.0.1:${e2ePort()}`,
	viewport: { width: 1280, height: 900 },
	deviceScaleFactor: 1,
	colorScheme: "light",
	contextOptions: { reducedMotion: "reduce" },
	locale: "en-US",
	timezoneId: "UTC",
	trace: "retain-on-failure",
	video: process.env.E2E_VIDEO ? "on" : "off",
};

const reporter: PlaywrightTestConfig["reporter"] = [
	["list"],
	["html", { open: "never", outputFolder: "../../../playwright-report" }],
	["./helpers/timing-reporter.ts"],
	[
		"json",
		{
			outputFile: path.join(
				frontendRoot,
				"test-results",
				String(basePort()),
				"report.json",
			),
		},
	],
];

export default defineConfig({
	testMatch: /\.e2e\.ts$/,
	globalSetup: "./global-setup.ts",
	timeout: 90_000,
	fullyParallel: false,
	workers: restart ? 1 : applied || autoWorkers(1),
	retries: gate ? 1 : 0,
	reporter,
	outputDir: path.join(frontendRoot, "test-results", String(basePort())),
	snapshotPathTemplate: "{testDir}/__screenshots__/{testFileName}/{arg}{ext}",
	expect: {
		toHaveScreenshot: {
			animations: "disabled",
			caret: "hide",
			scale: "css",
			maxDiffPixelRatio: 0,
		},
	},
	use,
	projects: restart
		? restartProjects()
		: suiteProjects({
				tmp: process.env.E2E_TMP === "1" && !gate,
				live: process.env.E2E_LIVE === "1" && !gate,
				probe: probeEnabled(),
			}),
});
