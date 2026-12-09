import { describe, expect, test } from "bun:test";
import { plan, type VideoPlan } from "../plan";
import type { Probe } from "../probe";
import type { HdrTransfer } from "../streams";

const clip = (transfer?: HdrTransfer): Probe => ({
	path: "/tmp/in.mov",
	kind: "video",
	subsampled: true,
	mimeType: "video/quicktime",
	decision: { route: "video" },
	streams: {
		video: 9_000_000,
		hasAudio: false,
		...(transfer ? { transfer } : {}),
	},
});

const videoPlanOf = (probe: Probe, combineJobs = false): VideoPlan => {
	const result = plan(probe, "/out", "a.webm", undefined, { combineJobs });
	if (result.kind !== "video") throw new Error("expected a video plan");
	return result;
};

const after = (command: string[], flag: string) =>
	command.includes(flag) ? command[command.indexOf(flag) + 1] : undefined;

const TODAYS_POSTER = [
	"ffmpeg",
	"-y",
	"-i",
	"/tmp/in.mov",
	"-frames:v",
	"1",
	"-map_metadata",
	"-1",
	"-map_chapters",
	"-1",
	"-fflags",
	"+bitexact",
	"-flags:v",
	"+bitexact",
	"/out/a-poster.avif",
];

describe("an SDR video", () => {
	const result = videoPlanOf(clip());

	test("keeps today's single-frame poster and no HDR poster", () => {
		expect(result.commands[2]).toEqual(TODAYS_POSTER);
		expect(result.hdrPoster).toBeUndefined();
		expect("hdrPoster" in result).toBe(false);
	});
});

describe.each([
	["pq", "5.6224"],
	["hlg", "2.3004"],
] as const)("a %s video", (transfer, stops) => {
	const result = videoPlanOf(clip(transfer));
	const poster = result.hdrPoster!;
	const [frame, toneMap, base, alternate, combine, strip, check] =
		poster?.commands ?? [];

	test("keeps today's poster as the fallback and adds an HDR poster in scratch", () => {
		expect(result.commands[2]).toEqual(TODAYS_POSTER);
		expect(poster.scratch).toBe("/out/scratch");
		expect(poster.commands).toHaveLength(7);
	});

	test("takes the first frame, at most 1360 px wide, into a ProRes 4444 clip", () => {
		expect(frame.slice(0, 4)).toEqual(["ffmpeg", "-y", "-i", "/tmp/in.mov"]);
		expect(after(frame, "-frames:v")).toBe("1");
		expect(after(frame, "-vf")).toContain("min(1360,iw)");
		expect(after(frame, "-c:v")).toBe("prores_ks");
		expect(frame.at(-1)).toBe("/out/scratch/a-poster-frame.mov");
	});

	test("tone-maps that frame with avconvert's H.264 preset, as for i-am-21", () => {
		expect(toneMap).toEqual([
			"avconvert",
			"--preset",
			"PresetHighestQuality",
			"--source",
			"/out/scratch/a-poster-frame.mov",
			"--output",
			"/out/scratch/a-poster-sdr.mp4",
			"--replace",
		]);
	});

	test("keeps the tone-mapped values as the base and makes the alternate BT.709 PQ", () => {
		expect(base).toEqual([
			"ffmpeg",
			"-y",
			"-i",
			"/out/scratch/a-poster-sdr.mp4",
			"-frames:v",
			"1",
			"-update",
			"1",
			"-vf",
			"scale=flags=accurate_rnd+full_chroma_int",
			"-pix_fmt",
			"rgb24",
			"/out/scratch/a-poster-base.png",
		]);
		expect(after(alternate, "-i")).toBe("/out/scratch/a-poster-frame.mov");
		expect(after(alternate, "-vf")).toBe(
			"scale=out_primaries=bt709:out_transfer=smpte2084",
		);
		expect(after(alternate, "-pix_fmt")).toBe("rgb48be");
	});

	test("combines with the photo settings into the poster file", () => {
		expect(combine.slice(0, 5)).toEqual([
			"avifgainmaputil",
			"combine",
			"/out/scratch/a-poster-base.png",
			"/out/scratch/a-poster-alternate.png",
			"/out/a-poster.avif",
		]);
		expect(after(combine, "--cicp-base")).toBe("1/13/6");
		expect(after(combine, "--cicp-alternate")).toBe("1/16/6");
		expect(after(combine, "--max-headroom")).toBe(stops);
		expect(after(combine, "-q")).toBe("82");
		expect(after(combine, "--qgain-map")).toBe("90");
		expect(after(combine, "-s")).toBe("4");
		expect(after(combine, "--yuv-gain-map")).toBe("400");
		expect(after(combine, "--downscaling")).toBe("2");
		expect(combine).not.toContain("--jobs");
	});

	test("strips metadata, then fails the step if the gain map is missing", () => {
		expect(strip).toEqual([
			"exiftool",
			"-all=",
			"-overwrite_original",
			"/out/a-poster.avif",
		]);
		expect(check).toEqual([
			"avifgainmaputil",
			"printmetadata",
			"/out/a-poster.avif",
		]);
	});
});

test("an HDR poster uses every core when combine can", () => {
	const combine = videoPlanOf(clip("pq"), true).hdrPoster!.commands[4];
	expect(after(combine, "--jobs")).toBe("all");
});
