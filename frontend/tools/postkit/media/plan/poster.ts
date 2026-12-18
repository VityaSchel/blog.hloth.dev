import path from "node:path";
import type { HdrTransfer } from "../streams";
import { combine, HDR_WIDTHS } from "./hdr";
import {
	CICP,
	type EncodeSettings,
	type HdrPoster,
	type ToolCapabilities,
} from "./types";

const SDR_WHITE_NITS = 203;

const PEAK_NITS: Record<HdrTransfer, number> = { pq: 10_000, hlg: 1000 };

export const POSTER_WIDTH = Math.max(...HDR_WIDTHS);

export const POSTER_CICP: [string, string] = [CICP.srgb, "1/16/6"];

export const POSTER_QUALITY = { quality: 60, gainMapQuality: 60 };

export const posterHeadroom = (transfer: HdrTransfer) =>
	PEAK_NITS[transfer] / SDR_WHITE_NITS;

const frameOf = (input: string[], frame: string) => [
	"ffmpeg",
	"-y",
	...input,
	"-frames:v",
	"1",
	"-an",
	"-vf",
	`scale='trunc(min(${POSTER_WIDTH},iw)/2)*2':-2:flags=lanczos`,
	"-c:v",
	"prores_ks",
	"-profile:v",
	"4444",
	"-pix_fmt",
	"yuv444p10le",
	"-avoid_negative_ts",
	"make_zero",
	frame,
];

const toneMap = (frame: string, sdr: string) => [
	"avconvert",
	"--preset",
	"PresetHighestQuality",
	"--source",
	frame,
	"--output",
	sdr,
	"--replace",
];

const still = (input: string, format: string, png: string, filter?: string) => [
	"ffmpeg",
	"-y",
	"-i",
	input,
	"-frames:v",
	"1",
	"-update",
	"1",
	...(filter ? ["-vf", filter] : []),
	"-pix_fmt",
	format,
	png,
];

export const hdrPosterPlan = (
	input: string[],
	output: string,
	transfer: HdrTransfer,
	settings: EncodeSettings,
	scratch: string,
	capabilities: ToolCapabilities,
): HdrPoster => {
	const stem = path.basename(output, ".avif");
	const [frame, sdr, base, alternate] = [
		"frame.mov",
		"sdr.mp4",
		"base.png",
		"alternate.png",
	].map((name) => path.join(scratch, `${stem}-${name}`));
	return {
		scratch,
		commands: [
			frameOf(input, frame),
			toneMap(frame, sdr),
			still(sdr, "rgb24", base, "scale=flags=accurate_rnd+full_chroma_int"),
			still(
				frame,
				"rgb48be",
				alternate,
				"scale=out_primaries=bt709:out_transfer=smpte2084",
			),
			combine(
				base,
				alternate,
				output,
				posterHeadroom(transfer),
				POSTER_CICP,
				{ ...settings, ...POSTER_QUALITY },
				capabilities,
			),
			["exiftool", "-all=", "-overwrite_original", output],
			["avifgainmaputil", "printmetadata", output],
		],
	};
};
