import type { PlaywrightTestConfig, Project } from "@playwright/test";
import { quarantineGrep } from "./quarantine-grep";

type Engine = "chromium" | "firefox";
type Projects = NonNullable<PlaywrightTestConfig["projects"]>;

export const GATE_PROJECTS = [
	"gallery",
	"views-firefox",
	"contracts",
	"real-post",
	"legacy",
	"serial",
];

const SERIAL_AFTER = GATE_PROJECTS.filter((name) => name !== "serial");

export const RESTART_SPEC = /(^|\/)restart-undo\.e2e\.ts$/;
const SCRATCH = /(^|\/)(tmp|zz)-[^/]*\.e2e\.ts$/;
const LIVE_SPEC = /(^|\/)live-draft\.e2e\.ts$/;
const PROBE_SPEC = /(^|\/)worker-probe\.e2e\.ts$/;

const SYSTEM_CHROMIUM = "/Applications/Chromium.app/Contents/MacOS/Chromium";

export const engineUse = (engine: Engine): PlaywrightTestConfig["use"] =>
	engine === "firefox"
		? {
				browserName: "firefox",
				launchOptions: {
					firefoxUserPrefs: { "dom.events.testing.asyncClipboard": true },
				},
			}
		: {
				browserName: "chromium",
				launchOptions:
					process.env.E2E_SYSTEM_CHROMIUM === "1"
						? { executablePath: SYSTEM_CHROMIUM }
						: {},
			};

const legacy = (name: string, engine: Engine, probe: boolean): Project => ({
	name,
	testDir: "./specs",
	testIgnore: [
		SCRATCH,
		LIVE_SPEC,
		RESTART_SPEC,
		...(probe ? [] : [PROBE_SPEC]),
	],
	use: engineUse(engine),
});

const scratch = (name: string, engine: Engine): Project => ({
	name,
	testDir: "./specs",
	testMatch: SCRATCH,
	use: engineUse(engine),
});

const GALLERY_USE: Project["use"] = {
	viewport: { width: 720, height: 900 },
	contextOptions: { reducedMotion: "reduce" },
	locale: "en-US",
	timezoneId: "UTC",
};

const GOLDEN_EXPECT: Project["expect"] = {
	toHaveScreenshot: {
		pathTemplate: "{testDir}/../goldens/{arg}{ext}",
		scale: "device",
		animations: "disabled",
		caret: "hide",
		threshold: 0.1,
		maxDiffPixels: 0,
	},
};

type Options = { tmp: boolean; live: boolean; probe: boolean };

export const restartProjects = (): Projects => [
	{
		name: "restart",
		testDir: "./specs",
		testMatch: RESTART_SPEC,
		use: engineUse("chromium"),
	},
];

export const suiteProjects = ({ tmp, live, probe }: Options): Projects => [
	{
		name: "gallery",
		testDir: "./gallery",
		fullyParallel: true,
		expect: GOLDEN_EXPECT,
		use: { ...engineUse("chromium"), ...GALLERY_USE, deviceScaleFactor: 2 },
	},
	{
		name: "views-firefox",
		testDir: "./gallery",
		fullyParallel: true,
		grep: /@view|@harness/,
		use: { ...engineUse("firefox"), ...GALLERY_USE },
	},
	{
		name: "contracts",
		testDir: "./contracts",
		testMatch: /\.contract\.ts$/,
		fullyParallel: true,
		use: engineUse("firefox"),
	},
	{
		name: "real-post",
		testDir: "./real-post",
		testIgnore: SCRATCH,
		fullyParallel: true,
		use: engineUse("firefox"),
	},
	legacy("legacy", "chromium", probe),
	{
		name: "serial",
		testDir: "./serial",
		testIgnore: SCRATCH,
		workers: 1,
		dependencies: SERIAL_AFTER,
		use: engineUse("firefox"),
	},
	legacy("legacy-firefox", "firefox", probe),
	{
		name: "quarantine",
		testDir: ".",
		testMatch: /\.(e2e|contract)\.ts$/,
		testIgnore: [SCRATCH, LIVE_SPEC, RESTART_SPEC, PROBE_SPEC],
		grep: quarantineGrep(),
		use: engineUse("firefox"),
	},
	...(tmp
		? [scratch("tmp", "firefox"), scratch("tmp-chromium", "chromium")]
		: []),
	...(live
		? [
				{
					name: "live",
					testDir: "./specs",
					testMatch: LIVE_SPEC,
					use: engineUse("firefox"),
				},
			]
		: []),
];

export const projectEngines: Record<string, Engine> = {
	gallery: "chromium",
	"views-firefox": "firefox",
	contracts: "firefox",
	"real-post": "firefox",
	serial: "firefox",
	legacy: "chromium",
	"legacy-firefox": "firefox",
	quarantine: "firefox",
	tmp: "firefox",
	"tmp-chromium": "chromium",
	live: "firefox",
	restart: "chromium",
};

export const projectDependencies: Record<string, string[]> = {
	serial: SERIAL_AFTER,
};
