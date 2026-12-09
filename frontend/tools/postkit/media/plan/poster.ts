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

export const posterHeadroom = (transfer: HdrTransfer) =>
	PEAK_NITS[transfer] / SDR_WHITE_NITS;

const frameOf = (source: string, frame: string) => [
	"ffmpeg",
	"-y",
	"-i",
	source,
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

const still = (input: string, filter: string, format: string, png: string) => [
	"ffmpeg",
	"-y",
	"-i",
	input,
	"-frames:v",
	"1",
	"-update",
	"1",
	"-vf",
	filter,
	"-pix_fmt",
	format,
	png,
];

export const hdrPosterPlan = (
	source: string,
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
			frameOf(source, frame),
			toneMap(frame, sdr),
			still(
				sdr,
				"colorspace=all=bt709:trc=srgb:format=yuv444p12",
				"rgb24",
				base,
			),
			still(
				frame,
				"scale=out_primaries=bt709:out_transfer=smpte2084",
				"rgb48be",
				alternate,
			),
			combine(
				base,
				alternate,
				output,
				posterHeadroom(transfer),
				POSTER_CICP,
				settings,
				capabilities,
			),
			["exiftool", "-all=", "-overwrite_original", output],
			["avifgainmaputil", "printmetadata", output],
		],
	};
};
