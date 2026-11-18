import path from "node:path";
import { run } from "../toolchain";

export const HEADROOM_TOLERANCE = 0.05;

export const GAIN_MAP_LOST = "postkit: gain map lost";

const ALTERNATE_HEADROOM = /Alternate headroom:\s*(-?[\d.]+)/;
const RESOLUTION = /Resolution\s*:\s*(\d+)x(\d+)/;
const PRIMARIES = /Color Primaries:\s*(\d+)/;

export type AvifBase = { width: number; height: number; primaries: number };

export const alternateHeadroomOf = async (file: string) => {
	const { stdout, code } = await run([
		"avifgainmaputil",
		"printmetadata",
		file,
	]);
	const match = ALTERNATE_HEADROOM.exec(stdout);
	return code === 0 && match ? Number(match[1]) : null;
};

export const avifBaseOf = async (file: string): Promise<AvifBase | null> => {
	const { stdout, code } = await run(["avifdec", "--info", file]);
	const size = RESOLUTION.exec(stdout);
	const primaries = PRIMARIES.exec(stdout);
	if (code !== 0 || !size || !primaries) return null;
	return {
		width: Number(size[1]),
		height: Number(size[2]),
		primaries: Number(primaries[1]),
	};
};

export type HeadroomCheck = { stops: number; exact: boolean };

const within = (stops: number, { stops: source, exact }: HeadroomCheck) =>
	exact
		? Math.abs(stops - source) <= HEADROOM_TOLERANCE
		: stops > 0 && stops <= source + HEADROOM_TOLERANCE;

const checkOne = async (file: string, check: HeadroomCheck) => {
	const stops = await alternateHeadroomOf(file);
	const name = path.basename(file);
	if (stops === null) throw new Error(`${GAIN_MAP_LOST}: ${name} has none`);
	if (!within(stops, check))
		throw new Error(
			`${GAIN_MAP_LOST}: ${name} headroom ${stops} stops, source ${check.stops.toFixed(4)}`,
		);
};

export const checkGainMaps = async (
	outputs: string[],
	check: HeadroomCheck,
) => {
	for (const output of outputs) await checkOne(output, check);
};
