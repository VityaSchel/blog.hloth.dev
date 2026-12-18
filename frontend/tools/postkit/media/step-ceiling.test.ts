import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StepCeilingHit, stepCeiling, withinCeiling } from "./step-ceiling";
import { Canceled, isCanceled } from "./cancel";
import { probe } from "./probe";
import { plan, type HdrPlan, type StillPlan, type VideoPlan } from "./plan";
import { locate, runOrThrow } from "./toolchain";

const still: StillPlan = { kind: "still", output: "a.avif", commands: [] };

const hdr: HdrPlan = {
	kind: "hdr",
	output: "a.avif",
	outputs: [],
	scratch: "scratch",
	jobs: [],
	headroom: { stops: 2, exact: false },
};

const video = (duration?: number): VideoPlan => ({
	kind: "video",
	output: "a.webm",
	hevcOutput: "a-hvc1.mp4",
	posterOutput: "a-poster.avif",
	commands: [],
	...(duration === undefined ? {} : { duration }),
});

describe("step ceilings by route", () => {
	test("stills get 180 s and HDR 300 s per step", () => {
		expect(stepCeiling(still)).toBe(180_000);
		expect(stepCeiling(hdr)).toBe(300_000);
	});

	test("videos get the larger of 120 s and 8 times the clip", () => {
		expect(stepCeiling(video())).toBe(120_000);
		expect(stepCeiling(video(4))).toBe(120_000);
		expect(stepCeiling(video(15))).toBe(120_000);
		expect(stepCeiling(video(60))).toBe(480_000);
		expect(stepCeiling(video(92.5))).toBe(740_000);
	});
});

describe("withinCeiling", () => {
	const waitFor = (signal: AbortSignal) =>
		new Promise((_resolve, reject) =>
			signal.addEventListener("abort", () => reject(new Canceled())),
		);

	test("canceling inside the ceiling stays a cancel", async () => {
		const controller = new AbortController();
		setTimeout(() => controller.abort(), 20);
		const error = await withinCeiling(
			"encoding",
			2000,
			controller.signal,
			waitFor,
		).catch((reason: unknown) => reason);
		expect(isCanceled(error)).toBe(true);
	});

	test("running past the ceiling names the step and its limit", async () => {
		const error = await withinCeiling(
			"full size",
			30,
			undefined,
			waitFor,
		).catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(StepCeilingHit);
		expect((error as Error).message).toBe(
			"postkit: step ceiling: full size ran past 0.03 s",
		);
	});

	test("work that finishes in time returns its value", async () => {
		expect(await withinCeiling("decoding", 500, undefined, async () => 7)).toBe(
			7,
		);
	});
});

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-ceiling-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

describe.skipIf(!locate("ffmpeg") || !locate("exiftool"))("clip length", () => {
	test("a probed clip carries its duration into the video plan", async () => {
		const clip = path.join(workspace, "clip.mp4");
		await runOrThrow([
			"ffmpeg",
			"-v",
			"error",
			"-f",
			"lavfi",
			"-i",
			"testsrc=duration=20:size=64x48:rate=5",
			"-c:v",
			"libx264",
			clip,
		]);
		const probed = await probe(clip);
		expect(probed.duration).toBeCloseTo(20, 0);
		const result = plan(probed, workspace, "abc.webm");
		expect(result.kind).toBe("video");
		expect(stepCeiling(result)).toBeCloseTo(160_000, -3);
	});
});
