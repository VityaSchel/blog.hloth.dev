import type { Probe } from "../probe";
import type { EncodeSettings, VideoPlan } from "./types";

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

export const videoPlan = (
	probe: Probe,
	output: string,
	settings: EncodeSettings,
): VideoPlan => {
	const base = output.replace(/\.webm$/, "");
	const hevcOutput = `${base}-hvc1.mp4`;
	const posterOutput = `${base}-poster.avif`;
	return {
		kind: "video",
		output,
		hevcOutput,
		posterOutput,
		...(probe.duration === undefined ? {} : { duration: probe.duration }),
		commands: [
			[
				"ffmpeg",
				"-y",
				"-i",
				probe.path,
				...STRIP_METADATA,
				"-c:v",
				"libsvtav1",
				"-crf",
				String(settings.crf),
				"-c:a",
				"libopus",
				"-b:a",
				settings.audioBitrate,
				output,
			],
			[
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
				String(settings.crf),
				"-c:a",
				"aac",
				"-b:a",
				settings.audioBitrate,
				"-movflags",
				"+faststart",
				hevcOutput,
			],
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
