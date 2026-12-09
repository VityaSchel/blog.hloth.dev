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

export type VideoPlan = {
	kind: "video";
	output: string;
	posterOutput: string;
	hevcOutput: string;
	commands: string[][];
	duration?: number;
	shrink?: Record<string, ShrinkSteps>;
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

export const colorSpaceOf = (probe: Probe): ColorSpace =>
	probe.iccDescription?.toLowerCase().includes("p3") ? "display-p3" : "srgb";
