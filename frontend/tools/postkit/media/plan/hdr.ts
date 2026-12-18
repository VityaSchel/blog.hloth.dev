import path from "node:path";
import { HDR_PAIR, type HdrReport } from "../hdr/pair";
import { variantFileName } from "../naming";
import type { Probe } from "../probe";
import { tonemapCicp, tonemapPair } from "./tonemap";
import {
	CICP,
	CICP_PQ_P3,
	type EncodeSettings,
	type HdrPlan,
	type ToolCapabilities,
} from "./types";

export const HDR_WIDTHS = [680, 1360] as const;

type HdrProbe = Probe & { hdr: HdrReport };

const pairCommands = (
	probe: HdrProbe,
	base: string,
	alternate: string,
	width: number | null,
): string[][] => {
	const gainMap = probe.gainMap;
	if (gainMap?.tonemap)
		return tonemapPair(probe.path, base, alternate, width, gainMap.stops);
	return [
		[
			HDR_PAIR,
			"pair",
			probe.path,
			base,
			alternate,
			...(width === null ? [] : [String(width)]),
		],
	];
};

const cicpOf = (probe: HdrProbe): [string, string] => {
	const tonemap = probe.gainMap?.tonemap;
	return tonemap
		? tonemapCicp(tonemap.primaries)
		: [CICP["display-p3"], CICP_PQ_P3];
};

export const variantWidths = (originalWidth: number): (number | null)[] => [
	...HDR_WIDTHS.filter((width) => width < originalWidth),
	null,
];

export const headroomStops = (headroom: number) =>
	Math.max(Math.log2(headroom), 0).toFixed(4);

export const combine = (
	base: string,
	alternate: string,
	output: string,
	headroom: number,
	[cicpBase, cicpAlternate]: [string, string],
	settings: EncodeSettings,
	capabilities: ToolCapabilities,
) => [
	"avifgainmaputil",
	"combine",
	base,
	alternate,
	output,
	"--ignore-profile",
	"--cicp-base",
	cicpBase,
	"--cicp-alternate",
	cicpAlternate,
	"--max-headroom",
	headroomStops(headroom),
	"--yuv-gain-map",
	"400",
	"--downscaling",
	"2",
	"-y",
	"420",
	"-q",
	String(settings.quality),
	"--qgain-map",
	String(settings.gainMapQuality),
	"-s",
	String(settings.speed),
	...(capabilities.combineJobs ? ["--jobs", "all"] : []),
];

export const hdrPlan = (
	probe: HdrProbe,
	output: string,
	settings: EncodeSettings,
	scratch: string,
	capabilities: ToolCapabilities,
): HdrPlan => {
	const directory = path.dirname(output);
	const fileName = path.basename(output);
	const outputs: string[] = [];
	const jobs: string[][][] = [];
	const widths = variantWidths(probe.hdr.width);
	for (const width of widths) {
		const name = variantFileName(fileName, width);
		const target = path.join(directory, name);
		const stem = path.basename(name, ".avif");
		const base = path.join(scratch, `${stem}-base.png`);
		const alternate = path.join(scratch, `${stem}-alternate.png`);
		if (width === null) outputs.unshift(target);
		else outputs.push(target);
		jobs.push([
			...pairCommands(probe, base, alternate, width),
			combine(
				base,
				alternate,
				target,
				probe.hdr.headroom,
				cicpOf(probe),
				settings,
				capabilities,
			),
			["exiftool", "-all=", "-overwrite_original", target],
		]);
	}
	return {
		kind: "hdr",
		output: outputs[0],
		outputs,
		scratch,
		jobs,
		widths,
		headroom: probe.gainMap
			? { stops: probe.gainMap.stops, exact: true }
			: { stops: Math.log2(probe.hdr.headroom), exact: false },
	};
};
