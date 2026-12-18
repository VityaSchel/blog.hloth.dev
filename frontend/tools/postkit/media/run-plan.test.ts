import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runPlan } from "./run-plan";
import { isCanceled } from "./cancel";
import { StepCeilingHit } from "./step-ceiling";
import { friendlyError } from "./errors";
import type { HdrPlan } from "./plan";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-run-plan-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

const sh = (script: string) => ["sh", "-c", script];

const hdrPlan = (name: string, jobs: string[][][]): HdrPlan => {
	const scratch = path.join(workspace, name, "scratch");
	return {
		kind: "hdr",
		output: path.join(workspace, name, "a.avif"),
		outputs: [],
		scratch,
		jobs,
		widths: [680, 1360, null],
		headroom: { stops: 2, exact: false },
	};
};

describe("progress and cancellation", () => {
	test("each finished width reports a step", async () => {
		const steps: string[] = [];
		await runPlan(
			hdrPlan("steps", [[sh("true")], [sh("sleep 0.05")], [sh("sleep 0.1")]]),
			{
				onStep: (done, total, step) => steps.push(`${done}/${total} ${step}`),
			},
		);
		expect(steps).toEqual(["1/3 680 px", "2/3 1360 px", "3/3 full size"]);
	});

	test("aborting kills running encoders and stops later steps", async () => {
		const marker = path.join(workspace, "late");
		const controller = new AbortController();
		const started = Date.now();
		const running = runPlan(
			hdrPlan("abort", [[sh("sleep 5"), sh(`touch ${marker}`)]]),
			{ signal: controller.signal },
		);
		setTimeout(() => controller.abort(), 100);
		const error = await running.catch((reason: unknown) => reason);
		expect(isCanceled(error)).toBe(true);
		expect(Date.now() - started).toBeLessThan(3000);
		expect(existsSync(marker)).toBe(false);
	});

	test("an ImageMagick still reports decoding, then encoding, and cleans its scratch", async () => {
		const directory = path.join(workspace, "magick");
		const scratch = path.join(directory, "scratch");
		const output = path.join(directory, "out.avif");
		const steps: string[] = [];
		await runPlan(
			{
				kind: "still",
				output,
				decoder: "magick",
				scratch,
				commands: [
					sh(`printf bytes > ${scratch}/a.png`),
					sh(`cat ${scratch}/a.png > ${output}`),
				],
			},
			{ onStep: (done, total, step) => steps.push(`${done}/${total} ${step}`) },
		);
		expect(steps).toEqual(["1/2 decoding", "2/2 encoding"]);
		expect(await Bun.file(output).text()).toBe("bytes");
		expect(await readdir(directory)).toEqual(["out.avif"]);
	});

	test("an ImageIO still removes its decoded scratch PNG", async () => {
		const scratch = path.join(workspace, "imageio", "scratch");
		const output = path.join(workspace, "imageio", "out.avif");
		const steps: number[] = [];
		await runPlan(
			{
				kind: "still",
				output,
				decoder: "imageio",
				scratch,
				commands: [sh(`touch ${scratch}/a.png`), sh(`touch ${output}`)],
			},
			{ onStep: (done) => steps.push(done) },
		);
		expect(steps).toEqual([1, 2]);
		expect(existsSync(scratch)).toBe(false);
		expect(existsSync(output)).toBe(true);
	});
});

describe("re-encoding an AVIF never grows it", () => {
	const bytes = (count: number, file: string) =>
		sh(`head -c ${count} /dev/zero > ${file}`);

	test("lower-quality passes run only while the output is not smaller", async () => {
		const folder = path.join(workspace, "shrink");
		const source = path.join(folder, "source.avif");
		const output = path.join(folder, "out.avif");
		await runPlan({
			kind: "still",
			output,
			commands: [sh(`mkdir -p ${folder}`), bytes(100, source)],
		});
		const log = path.join(folder, "log");
		await runPlan({
			kind: "still",
			output,
			commands: [bytes(120, output)],
			shrink: {
				source,
				commands: [
					sh(`echo a >> ${log} && head -c 100 /dev/zero > ${output}`),
					sh(`echo b >> ${log} && head -c 90 /dev/zero > ${output}`),
					sh(`echo c >> ${log} && head -c 10 /dev/zero > ${output}`),
				],
			},
		});
		expect(await Bun.file(log).text()).toBe("a\nb\n");
		expect(Bun.file(output).size).toBe(90);
	});
});

describe("step ceilings", () => {
	const tight = { ceiling: () => 150 };
	const failure = (running: Promise<unknown>) =>
		running.catch((reason: unknown) => reason);

	test("a hung still step fails naming the step and frees the slot", async () => {
		const marker = path.join(workspace, "hung-still");
		const started = Date.now();
		const error = await failure(
			runPlan(
				{
					kind: "still",
					output: path.join(workspace, "hung.avif"),
					commands: [sh("true"), sh(`trap '' TERM; sleep 2; touch ${marker}`)],
				},
				tight,
			),
		);
		expect(error).toBeInstanceOf(StepCeilingHit);
		expect((error as StepCeilingHit).step).toBe("encoding");
		expect(friendlyError(error).message).toContain("stopped responding");
		expect(friendlyError(error).retry).toBe(true);
		expect(Date.now() - started).toBeLessThan(1000);
		await Bun.sleep(2500);
		expect(existsSync(marker)).toBe(false);
	});

	test("an HDR width past its ceiling stops the other widths", async () => {
		const marker = path.join(workspace, "hdr-late");
		const error = await failure(
			runPlan(
				hdrPlan("hung-hdr", [
					[sh("true")],
					[sh("sleep 10")],
					[sh("sleep 4"), sh(`touch ${marker}`)],
				]),
				{ ceiling: () => 2_000 },
			),
		);
		expect((error as StepCeilingHit).step).toBe("1360 px");
		expect(await Bun.sleep(3_000).then(() => existsSync(marker))).toBe(false);
	}, 20_000);

	test("each video step gets its own ceiling", async () => {
		const steps: string[] = [];
		const error = await failure(
			runPlan(
				{
					kind: "video",
					output: path.join(workspace, "clip.webm"),
					hevcOutput: path.join(workspace, "clip-hvc1.mp4"),
					posterOutput: path.join(workspace, "clip-poster.avif"),
					duration: 1,
					commands: [sh("sleep 0.1"), sh("sleep 0.1"), sh("sleep 30")],
				},
				{
					ceiling: () => 3000,
					onStep: (_done, _total, step) => steps.push(step),
				},
			),
		);
		expect(steps).toEqual(["AV1", "HEVC"]);
		expect((error as StepCeilingHit).message).toBe(
			"postkit: step ceiling: poster ran past 3 s",
		);
	});
});
