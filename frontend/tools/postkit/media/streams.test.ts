import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { probe } from "./probe";
import { probeStreams, ratesOf } from "./streams";
import { locate, runOrThrow } from "./toolchain";

describe("stream rates from ffprobe", () => {
	test("a phone clip reports its video and audio bitrates", () => {
		expect(
			ratesOf({
				streams: [
					{ codec_type: "video", bit_rate: "260934" },
					{ codec_type: "audio", bit_rate: "70321" },
				],
				format: { bit_rate: "326387" },
			}),
		).toEqual({ video: 260934, audio: 70321, hasAudio: true });
	});

	test("a WebM without stream rates takes the video rate from the container", () => {
		expect(
			ratesOf({
				streams: [{ codec_type: "video" }, { codec_type: "audio" }],
				format: { bit_rate: "582000" },
			}),
		).toEqual({ video: 582000, hasAudio: true });
	});

	test("the container rate minus a known audio rate is the video rate", () => {
		expect(
			ratesOf({
				streams: [
					{ codec_type: "audio", bit_rate: "128000" },
					{ codec_type: "video", bit_rate: "N/A" },
				],
				format: { bit_rate: "1128000" },
			}),
		).toEqual({ video: 1000000, audio: 128000, hasAudio: true });
	});

	test("a silent clip has no audio stream", () => {
		expect(
			ratesOf({ streams: [{ codec_type: "video", bit_rate: "83738" }] }),
		).toEqual({ video: 83738, hasAudio: false });
	});

	test("nothing known is reported as nothing known", () => {
		expect(ratesOf({})).toEqual({ hasAudio: false });
	});

	test.each([
		["smpte2084", "pq"],
		["arib-std-b67", "hlg"],
		["bt709", undefined],
		["unknown", undefined],
	])("a video transfer of %s reads as %s", (color_transfer, transfer) => {
		const rates = ratesOf({
			streams: [
				{ codec_type: "audio", color_transfer: "smpte2084" },
				{ codec_type: "video", color_transfer },
			],
		});
		expect(rates.transfer).toBe(transfer as "pq" | "hlg" | undefined);
	});
});

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-streams-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

const tools = ["ffmpeg", "ffprobe", "exiftool"];

describe.skipIf(!tools.every(locate))("ffprobe", () => {
	test("a probed clip with sound carries both rates", async () => {
		const clip = path.join(workspace, "clip.mp4");
		await runOrThrow([
			"ffmpeg",
			"-v",
			"error",
			"-f",
			"lavfi",
			"-i",
			"testsrc=duration=2:size=64x48:rate=10",
			"-f",
			"lavfi",
			"-i",
			"sine=duration=2",
			"-c:v",
			"libx264",
			"-c:a",
			"aac",
			"-b:a",
			"64k",
			clip,
		]);
		const { streams } = await probe(clip);
		expect(streams?.hasAudio).toBe(true);
		expect(streams?.video).toBeGreaterThan(0);
		expect(streams?.audio).toBeGreaterThan(0);
	});

	test.each([
		["smpte2084", "pq"],
		["arib-std-b67", "hlg"],
		["bt709", undefined],
	])("a clip tagged %s probes as %s", async (trc, transfer) => {
		const clip = path.join(workspace, `${trc}.mp4`);
		await runOrThrow([
			"ffmpeg",
			"-v",
			"error",
			"-f",
			"lavfi",
			"-i",
			"testsrc=duration=1:size=64x48:rate=10",
			"-vf",
			`setparams=color_trc=${trc}`,
			"-c:v",
			"libx265",
			"-x265-params",
			"log-level=error",
			clip,
		]);
		expect((await probe(clip)).streams?.transfer).toBe(
			transfer as "pq" | "hlg" | undefined,
		);
	});

	test("a file ffprobe cannot read gives no rates instead of failing", async () => {
		const broken = path.join(workspace, "broken.mp4");
		await Bun.write(broken, "not a video");
		expect(await probeStreams(broken)).toBeUndefined();
	});
});
