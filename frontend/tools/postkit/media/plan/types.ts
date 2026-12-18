import { fileURLToPath } from "node:url";
import type { Probe } from "../probe";
import type { Decoder } from "../formats";
import type { HeadroomCheck } from "../hdr/gain-map";

type ColorSpace = "srgb" | "display-p3";

export type EncodeSettings = {
	quality: number;
	gainMapQuality: number;
	speed: number;
	crf: number;
	audioBitrate: string;
};

export const defaultSettings: EncodeSettings = {
	quality: 82,
	gainMapQuality: 90,
	speed: 4,
	crf: 30,
	audioBitrate: "128k",
};

export type ShrinkSteps = { source: string; commands: string[][] };

export type StillPlan = {
	kind: "still";
	output: string;
	commands: string[][];
	decoder?: Decoder;
	scratch?: string;
	shrink?: ShrinkSteps;
};

export type HdrPoster = { scratch: string; commands: string[][] };

export type VideoPlan = {
	kind: "video";
	output: string;
	posterOutput: string;
	hevcOutput: string;
	commands: string[][];
	duration?: number;
	shrink?: Record<string, ShrinkSteps>;
	hdrPoster?: HdrPoster;
};

export type HdrPlan = {
	kind: "hdr";
	output: string;
	outputs: string[];
	scratch: string;
	jobs: string[][][];
	widths?: (number | null)[];
	headroom: HeadroomCheck;
};

export type Plan = StillPlan | HdrPlan | VideoPlan;

export type ToolCapabilities = { combineJobs: boolean };

export const baselineCapabilities: ToolCapabilities = { combineJobs: false };

export const CICP: Record<ColorSpace, string> = {
	srgb: "1/13/6",
	"display-p3": "12/13/6",
};

export const CICP_PQ_P3 = "12/16/6";

export const DISPLAY_P3_ICC = fileURLToPath(
	new URL("./display-p3.icc", import.meta.url),
);

export const profileArgs = (cicp: string): string[] =>
	cicp === CICP["display-p3"] ? ["--icc", DISPLAY_P3_ICC] : [];

const profileOf = (probe: Probe) => probe.iccDescription?.toLowerCase() ?? "";

export const convertsToDisplayP3 = (probe: Probe): boolean => {
	const profile = profileOf(probe);
	return profile !== "" && !profile.includes("p3") && !profile.includes("srgb");
};

export const colorSpaceOf = (probe: Probe): ColorSpace =>
	profileOf(probe).includes("p3") || convertsToDisplayP3(probe)
		? "display-p3"
		: "srgb";
