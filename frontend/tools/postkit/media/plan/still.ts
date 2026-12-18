import path from "node:path";
import { HDR_PAIR } from "../hdr/pair";
import type { Probe } from "../probe";
import {
	CICP,
	colorSpaceOf,
	convertsToDisplayP3,
	DISPLAY_P3_ICC,
	profileArgs,
	type EncodeSettings,
	type StillPlan,
} from "./types";

const avifenc = (
	settings: EncodeSettings,
	chroma: string,
	cicp: string,
	output: string,
) => [
	"-q",
	String(settings.quality),
	"-s",
	String(settings.speed),
	"-d",
	"8",
	"-y",
	chroma,
	"--cicp",
	cicp,
	...profileArgs(cicp),
	output,
];

const decodedPng = (scratch: string, output: string) =>
	path.join(scratch, `${path.basename(output, ".avif")}.png`);

export const stillPlan = (
	probe: Probe,
	output: string,
	settings: EncodeSettings,
	scratch: string,
): StillPlan => {
	const decoded = decodedPng(scratch, output);
	return {
		kind: "still",
		output,
		decoder: "magick",
		scratch,
		commands: [
			[
				"magick",
				probe.path,
				"-auto-orient",
				...(convertsToDisplayP3(probe) ? ["-profile", DISPLAY_P3_ICC] : []),
				"-define",
				"png:exclude-chunk=all",
				decoded,
			],
			[
				"avifenc",
				decoded,
				...avifenc(
					settings,
					probe.subsampled ? "420" : "444",
					CICP[colorSpaceOf(probe)],
					output,
				),
			],
		],
	};
};

const SHRINK_QUALITIES = [72, 62, 52];

const shrinkSteps = (
	probe: Probe,
	decoded: string,
	output: string,
	settings: EncodeSettings,
) =>
	probe.mimeType === "image/avif"
		? {
				source: probe.path,
				commands: SHRINK_QUALITIES.filter(
					(quality) => quality < settings.quality,
				).map((quality) => [
					"avifenc",
					decoded,
					...avifenc(
						{ ...settings, quality },
						"420",
						CICP["display-p3"],
						output,
					),
				]),
			}
		: undefined;

export const imageIoStillPlan = (
	probe: Probe,
	output: string,
	settings: EncodeSettings,
	scratch: string,
): StillPlan => {
	const decoded = decodedPng(scratch, output);
	const shrink = shrinkSteps(probe, decoded, output, settings);
	return {
		kind: "still",
		output,
		decoder: "imageio",
		scratch,
		commands: [
			[HDR_PAIR, "sdr", probe.path, decoded],
			[
				"avifenc",
				decoded,
				...avifenc(settings, "420", CICP["display-p3"], output),
			],
		],
		...(shrink ? { shrink } : {}),
	};
};
