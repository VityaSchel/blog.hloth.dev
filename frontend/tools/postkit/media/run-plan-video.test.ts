import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { runPlan } from "./run-plan";
import { isCanceled } from "./cancel";
import type { VideoPlan } from "./plan";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-run-video-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

const log = path.join(workspace, "log");

const write = (label: string, bytes: number, file: string) => [
	"sh",
	"-c",
	`echo ${label} >> "${log}" && head -c ${bytes} /dev/zero > "$0"`,
	file,
];

describe("a video encode larger than its source", () => {
	test("retries only that output, and only while it is not smaller", async () => {
		const file = (name: string) => path.join(workspace, name);
		const [source, webm, hevc, poster] = [
			"source.mp4",
			"clip.webm",
			"clip-hvc1.mp4",
			"clip-poster.avif",
		].map(file);
		await Bun.write(source, new Uint8Array(100));
		const steps: string[] = [];
		const plan: VideoPlan = {
			kind: "video",
			output: webm,
			hevcOutput: hevc,
			posterOutput: poster,
			commands: [
				write("av1", 180, webm),
				write("hevc", 60, hevc),
				write("poster", 10, poster),
			],
			shrink: {
				[webm]: {
					source,
					commands: [
						write("av1-36", 120, webm),
						write("av1-42", 95, webm),
						write("av1-48", 40, webm),
					],
				},
				[hevc]: { source, commands: [write("hevc-34", 30, hevc)] },
			},
		};
		await runPlan(plan, {
			onStep: (done, total, step) => steps.push(`${done}/${total} ${step}`),
		});
		expect((await Bun.file(log).text()).trim().split("\n")).toEqual([
			"av1",
			"av1-36",
			"av1-42",
			"hevc",
			"poster",
		]);
		expect(Bun.file(webm).size).toBe(95);
		expect(Bun.file(hevc).size).toBe(60);
		expect(steps).toEqual(["1/3 AV1", "2/3 HEVC", "3/3 poster"]);
	});
});

const posterPlan = (name: string, hdrCommands: string[][]) => {
	const directory = path.join(workspace, name);
	mkdirSync(directory, { recursive: true });
	const file = (suffix: string) => path.join(directory, `clip${suffix}`);
	const scratch = path.join(directory, "scratch");
	const plan: VideoPlan = {
		kind: "video",
		output: file(".webm"),
		hevcOutput: file("-hvc1.mp4"),
		posterOutput: file("-poster.avif"),
		commands: [
			write("av1", 1, file(".webm")),
			write("hevc", 1, file("-hvc1.mp4")),
			write("plain-poster", 3, file("-poster.avif")),
		],
		hdrPoster: { scratch, commands: hdrCommands },
	};
	return { plan, scratch, poster: file("-poster.avif") };
};

const inScratch = (scratch: string) => [
	"sh",
	"-c",
	`test -d "${scratch}" && echo in-scratch >> "${log}"`,
];

const logLines = async () => (await Bun.file(log).text()).trim().split("\n");

describe("an HDR video's poster", () => {
	test("is the gain-map poster when every step works, and its scratch goes", async () => {
		await Bun.write(log, "");
		const { plan, scratch, poster } = posterPlan("hdr-ok", []);
		plan.hdrPoster!.commands = [
			inScratch(scratch),
			write("gain-map-poster", 7, plan.posterOutput),
		];
		const fallbacks: unknown[] = [];
		const steps: string[] = [];
		await runPlan(plan, {
			onPosterFallback: (error) => fallbacks.push(error),
			onStep: (done, total, step) => steps.push(`${done}/${total} ${step}`),
		});
		expect(await logLines()).toEqual([
			"av1",
			"hevc",
			"in-scratch",
			"gain-map-poster",
		]);
		expect(Bun.file(poster).size).toBe(7);
		expect(fallbacks).toEqual([]);
		expect(steps).toEqual(["1/3 AV1", "2/3 HEVC", "3/3 poster"]);
		expect(existsSync(scratch)).toBe(false);
	});

	test("falls back to today's poster and reports why when a step fails", async () => {
		await Bun.write(log, "");
		const { plan, scratch, poster } = posterPlan("hdr-fails", [
			["sh", "-c", "echo no avconvert >&2; exit 3"],
		]);
		const fallbacks: unknown[] = [];
		await runPlan(plan, { onPosterFallback: (error) => fallbacks.push(error) });
		expect(await logLines()).toEqual(["av1", "hevc", "plain-poster"]);
		expect(Bun.file(poster).size).toBe(3);
		expect(fallbacks).toHaveLength(1);
		expect(String(fallbacks[0])).toContain("no avconvert");
		expect(existsSync(scratch)).toBe(false);
	});

	test("falls back when a step runs past the poster's ceiling", async () => {
		await Bun.write(log, "");
		const { plan } = posterPlan("hdr-hangs", [["sleep", "5"]]);
		const fallbacks: unknown[] = [];
		await runPlan(plan, {
			ceiling: () => 300,
			onPosterFallback: (error) => fallbacks.push(error),
		});
		expect(await logLines()).toEqual(["av1", "hevc", "plain-poster"]);
		expect(String(fallbacks[0])).toContain("step ceiling: poster");
	});

	test("a cancel during the HDR poster cancels the upload instead", async () => {
		await Bun.write(log, "");
		const controller = new AbortController();
		const { plan, scratch } = posterPlan("hdr-cancel", [["sleep", "5"]]);
		const fallbacks: unknown[] = [];
		setTimeout(() => controller.abort(), 300);
		const error = await runPlan(plan, {
			signal: controller.signal,
			onPosterFallback: (reason) => fallbacks.push(reason),
		}).catch((reason: unknown) => reason);
		expect(isCanceled(error)).toBe(true);
		expect(await logLines()).toEqual(["av1", "hevc"]);
		expect(fallbacks).toEqual([]);
		expect(existsSync(scratch)).toBe(false);
	});
});
