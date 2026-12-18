import type { Probe } from "../probe";
import {
	baselineCapabilities,
	type EncodeSettings,
	type ShrinkSteps,
	type ToolCapabilities,
	type VideoPlan,
} from "./types";
import { hdrPosterPlan } from "./poster";
import { audioBitrateOf, videoCapOf } from "./video-rates";

const STRIP_METADATA = [
	"-map_metadata",
	"-1",
	"-map_chapters",
	"-1",
	"-fflags",
	"+bitexact",
	"-flags:v",
	"+bitexact",
];

export const plainPoster = (input: string[], output: string) => [
	"ffmpeg",
	"-y",
	...input,
	"-frames:v",
	"1",
	...STRIP_METADATA,
	output,
];

const AV1_RETRY_CRF = [36, 42, 48];

const HEVC_RETRIES = [
	{ crf: 34, cap: 0.8 },
	{ crf: 38, cap: 0.64 },
];

type Encode = {
	probe: Probe;
	output: string;
	crf: number;
	audio: string | null;
};

const audioArgs = (codec: string, bitrate: string | null) =>
	bitrate === null ? ["-an"] : ["-c:a", codec, "-b:a", bitrate];

const av1 = ({ probe, output, crf, audio }: Encode) => [
	"ffmpeg",
	"-y",
	"-i",
	probe.path,
	...STRIP_METADATA,
	"-c:v",
	"libsvtav1",
	"-crf",
	String(crf),
	...audioArgs("libopus", audio),
	output,
];

const hevc = ({ probe, output, crf, audio }: Encode, cap = 1) => [
	"ffmpeg",
	"-y",
	"-i",
	probe.path,
	...STRIP_METADATA,
	"-c:v",
	"libx265",
	"-tag:v",
	"hvc1",
	"-x265-params",
	"info=0:log-level=none",
	"-crf",
	String(crf),
	...videoCapOf(probe.streams, cap),
	...audioArgs("aac", audio),
	"-movflags",
	"+faststart",
	output,
];

export const videoPlan = (
	probe: Probe,
	output: string,
	settings: EncodeSettings,
	scratch?: string,
	capabilities: ToolCapabilities = baselineCapabilities,
): VideoPlan => {
	const base = output.replace(/\.webm$/, "");
	const hevcOutput = `${base}-hvc1.mp4`;
	const posterOutput = `${base}-poster.avif`;
	const audio = audioBitrateOf(settings.audioBitrate, probe.streams);
	const encode = (target: string, crf: number): Encode => ({
		probe,
		output: target,
		crf,
		audio,
	});
	const retries = (commands: string[][]): ShrinkSteps => ({
		source: probe.path,
		commands,
	});
	const transfer = probe.streams?.transfer;
	const hdrPoster =
		transfer && scratch
			? hdrPosterPlan(
					["-i", probe.path],
					posterOutput,
					transfer,
					settings,
					scratch,
					capabilities,
				)
			: undefined;
	return {
		kind: "video",
		output,
		hevcOutput,
		posterOutput,
		...(probe.duration === undefined ? {} : { duration: probe.duration }),
		commands: [
			av1(encode(output, settings.crf)),
			hevc(encode(hevcOutput, settings.crf)),
			plainPoster(["-i", probe.path], posterOutput),
		],
		shrink: {
			[output]: retries(
				AV1_RETRY_CRF.filter((crf) => crf > settings.crf).map((crf) =>
					av1(encode(output, crf)),
				),
			),
			[hevcOutput]: retries(
				HEVC_RETRIES.filter(({ crf }) => crf > settings.crf).map(
					({ crf, cap }) => hevc(encode(hevcOutput, crf), cap),
				),
			),
		},
		...(hdrPoster ? { hdrPoster } : {}),
	};
};
