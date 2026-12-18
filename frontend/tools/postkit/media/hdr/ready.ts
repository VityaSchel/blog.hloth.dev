import { locate, probeTool } from "../toolchain";
import { hdrPairStatus } from "./pair";

export const canGenerateFixtures = () =>
	["ultrahdr_app", "exiftool", "swiftc"].every((tool) => locate(tool));

export const hdrPipelineReady = async () => {
	if (!canGenerateFixtures()) return false;
	const [pair, gainMap] = await Promise.all([
		hdrPairStatus(),
		probeTool("avifgainmaputil"),
	]);
	return pair.ok && gainMap.ok;
};
