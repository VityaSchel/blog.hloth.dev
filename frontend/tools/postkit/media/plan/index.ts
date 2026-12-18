import path from "node:path";
import type { Probe } from "../probe";
import {
	baselineCapabilities,
	defaultSettings,
	type EncodeSettings,
	type Plan,
	type ToolCapabilities,
} from "./types";
import { hdrPlan } from "./hdr";
import { imageIoStillPlan, stillPlan } from "./still";
import { videoPlan } from "./video";

export const plan = (
	probe: Probe,
	outputDirectory: string,
	fileName: string,
	settings: EncodeSettings = defaultSettings,
	capabilities: ToolCapabilities = baselineCapabilities,
): Plan => {
	const output = path.join(outputDirectory, fileName);
	const scratch = path.join(outputDirectory, "scratch");
	const decision = probe.decision;
	if (probe.kind === "video")
		return videoPlan(probe, output, settings, scratch, capabilities);
	if (probe.hdr)
		return hdrPlan(
			{ ...probe, hdr: probe.hdr },
			output,
			settings,
			scratch,
			capabilities,
		);
	if (decision?.route === "still" && decision.decoder === "imageio")
		return imageIoStillPlan(probe, output, settings, scratch);
	return stillPlan(probe, output, settings, scratch);
};

export { headroomStops, variantWidths } from "./hdr";
export * from "./types";
