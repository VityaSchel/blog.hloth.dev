import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runPlan } from "./run-plan";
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
