import { describe, expect, test } from "bun:test";
import { plan, type VideoPlan } from "../plan";
import type { Probe } from "../probe";
import type { StreamRates } from "../streams";

const clip = (
	streams?: StreamRates,
	overrides: Partial<Probe> = {},
): Probe => ({
	path: "/tmp/in.mp4",
	kind: "video",
	subsampled: true,
	mimeType: "video/mp4",
	decision: { route: "video" },
	...(streams ? { streams } : {}),
	...overrides,
});

const videoPlanOf = (probe: Probe): VideoPlan => {
	const result = plan(probe, "/out", "a.webm");
	if (result.kind !== "video") throw new Error("expected a video plan");
	return result;
};

const after = (command: string[], flag: string) =>
	command.includes(flag) ? command[command.indexOf(flag) + 1] : undefined;

const encodes = (probe: Probe) => {
	const [av1, hevc] = videoPlanOf(probe).commands;
	return { av1, hevc };
};

const audioOf = (audio?: number) =>
	after(encodes(clip({ video: 3_000_000, audio, hasAudio: true })).av1, "-b:a");

describe("video encodes without source rates", () => {
	const { av1, hevc } = encodes(clip());

	test("keep CRF 30 and 128 kbps audio, uncapped", () => {
		expect(after(av1, "-crf")).toBe("30");
		expect(after(hevc, "-crf")).toBe("30");
		expect(after(av1, "-b:a")).toBe("128k");
		expect(after(hevc, "-b:a")).toBe("128k");
		expect(hevc).not.toContain("-maxrate");
		expect(av1).not.toContain("-maxrate");
	});
});

describe("video encodes with source rates", () => {
	const { av1, hevc } = encodes(
		clip({ video: 260_934, audio: 70_321, hasAudio: true }),
	);

	test("HEVC keeps CRF 30 under a cap at the source's video bitrate", () => {
		expect(after(hevc, "-crf")).toBe("30");
		expect(after(hevc, "-maxrate")).toBe("261k");
		expect(after(hevc, "-bufsize")).toBe("522k");
	});

	test("AV1 keeps plain CRF 30, since SVT-AV1's cap overshoots", () => {
		expect(after(av1, "-crf")).toBe("30");
		expect(av1).not.toContain("-maxrate");
		expect(av1.join(" ")).not.toContain("mbr=");
	});

	test("both encode the audio at the source's step, not 128 kbps", () => {
		expect(after(av1, "-c:a")).toBe("libopus");
		expect(after(av1, "-b:a")).toBe("64k");
		expect(after(hevc, "-c:a")).toBe("aac");
		expect(after(hevc, "-b:a")).toBe("64k");
	});
});

describe("audio caps", () => {
	test.each([
		[317_153, "128k"],
		[256_199, "128k"],
		[100_000, "96k"],
		[88_000, "96k"],
		[87_000, "64k"],
		[70_321, "64k"],
		[62_641, "64k"],
		[44_000, "48k"],
		[20_000, "32k"],
	])("a %d bps source track encodes at %s", (rate, expected) => {
		expect(audioOf(rate)).toBe(expected);
	});

	test("an audio track of unknown bitrate keeps 128 kbps", () => {
		expect(audioOf(undefined)).toBe("128k");
	});

	test("a clip without sound writes no audio track", () => {
		const { av1, hevc } = encodes(clip({ video: 354_448, hasAudio: false }));
		for (const command of [av1, hevc]) {
			expect(command).toContain("-an");
			expect(command).not.toContain("-c:a");
			expect(command).not.toContain("-b:a");
		}
	});
});

describe("retries for an encode that comes out larger than its source", () => {
	const result = videoPlanOf(
		clip({ video: 260_934, audio: 70_321, hasAudio: true }),
	);
	const retries = result.shrink ?? {};

	test("AV1 retries at CRF 36, 42 and 48 into the same file", () => {
		const steps = retries[result.output];
		expect(steps.source).toBe("/tmp/in.mp4");
		expect(steps.commands.map((command) => after(command, "-crf"))).toEqual([
			"36",
			"42",
			"48",
		]);
		expect(steps.commands.every((c) => c.at(-1) === result.output)).toBe(true);
	});

	test("HEVC retries at CRF 34 and 38 with the cap lowered by a fifth each time", () => {
		const steps = retries[result.hevcOutput];
		expect(
			steps.commands.map((command) => [
				after(command, "-crf"),
				after(command, "-maxrate"),
			]),
		).toEqual([
			["34", "209k"],
			["38", "167k"],
		]);
		expect(steps.commands.every((c) => c.at(-1) === result.hevcOutput)).toBe(
			true,
		);
	});

	test("the poster has no retries and keeps its single frame", () => {
		expect(retries[result.posterOutput]).toBeUndefined();
		expect(after(result.commands[2], "-frames:v")).toBe("1");
		expect(result.commands[2].at(-1)).toBe(result.posterOutput);
	});

	test("every encode and retry strips metadata", () => {
		const all = [
			...result.commands,
			...Object.values(retries).flatMap((steps) => steps.commands),
		];
		for (const command of all) {
			expect(after(command, "-map_metadata")).toBe("-1");
			expect(command).toContain("+bitexact");
		}
	});
});

describe("HDR clips", () => {
	const hdr = clip(
		{ video: 44_201_485, audio: 256_199, hasAudio: true },
		{ hdr: { width: 1080, height: 1920, headroom: 4 } },
	);
	const result = videoPlanOf(hdr);
	const all = [
		...result.commands,
		...Object.values(result.shrink ?? {}).flatMap((steps) => steps.commands),
	];

	test("stay on the video route with only rate options added", () => {
		const { hevc } = encodes(hdr);
		expect(after(hevc, "-maxrate")).toBe("44201k");
		expect(after(hevc, "-b:a")).toBe("128k");
	});

	test("never get a filter, pixel format or colour override, so PQ and HLG tags pass through", () => {
		const override =
			/^-(vf|filter.*|lavfi|pix_fmt|color_.*|colorspace|color_range|sws_flags|tonemap)$/;
		for (const command of all)
			expect(command.filter((arg) => override.test(arg))).toEqual([]);
	});
});
