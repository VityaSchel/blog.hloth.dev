import type { HdrTransfer } from "../streams";
import { hdrPosterPlan } from "../plan/poster";
import { plainPoster } from "../plan/video";
import type {
	EncodeSettings,
	HdrPoster,
	ToolCapabilities,
} from "../plan/types";

export type FramePosterPlan = { fallback: string[]; hdrPoster?: HdrPoster };

export type FramePosterInput = {
	input: string[];
	output: string;
	transfer?: HdrTransfer;
	settings: EncodeSettings;
	scratch: string;
	capabilities: ToolCapabilities;
};

export const framePosterPlan = ({
	input,
	output,
	transfer,
	settings,
	scratch,
	capabilities,
}: FramePosterInput): FramePosterPlan => ({
	fallback: plainPoster(input, output),
	...(transfer
		? {
				hdrPoster: hdrPosterPlan(
					input,
					output,
					transfer,
					settings,
					scratch,
					capabilities,
				),
			}
		: {}),
});
