import type { Probe } from "../probe";
import type { EncodeSettings, VideoPlan } from "./types";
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

const hevc = ({ probe, output, crf, audio }: Encode) => [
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
	...videoCapOf(probe.streams),
	...audioArgs("aac", audio),
	"-movflags",
	"+faststart",
	output,
];

export const videoPlan = (
	probe: Probe,
	output: string,
	settings: EncodeSettings,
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
	return {
		kind: "video",
		output,
		hevcOutput,
		posterOutput,
		...(probe.duration === undefined ? {} : { duration: probe.duration }),
		commands: [
			av1(encode(output, settings.crf)),
			hevc(encode(hevcOutput, settings.crf)),
			[
				"ffmpeg",
				"-y",
				"-i",
				probe.path,
				"-frames:v",
				"1",
				...STRIP_METADATA,
				posterOutput,
			],
		],
	};
};
