import { readFile } from "node:fs/promises";
import path from "node:path";
import { runOrThrow } from "../toolchain";

const [WIDTH, HEIGHT] = [96, 54];
const SIZE = WIDTH * HEIGHT;
const TIE = 1;
const LIMIT = 12;

export const grayFrames = async (
	input: string[],
	count: number,
	scratch: string,
	signal?: AbortSignal,
) => {
	const output = path.join(scratch, `gray-${crypto.randomUUID()}.raw`);
	await runOrThrow(
		[
			"ffmpeg",
			"-v",
			"error",
			"-y",
			...input,
			"-an",
			"-frames:v",
			String(count),
			"-fps_mode",
			"passthrough",
			"-vf",
			`scale=${WIDTH}:${HEIGHT}:flags=area,format=gray`,
			"-f",
			"rawvideo",
			output,
		],
		signal,
	);
	const bytes = await readFile(output);
	return Array.from({ length: Math.floor(bytes.length / SIZE) }, (_, index) =>
		bytes.subarray(index * SIZE, (index + 1) * SIZE),
	);
};

export const difference = (a: Uint8Array, b: Uint8Array) => {
	let sum = 0;
	for (let index = 0; index < a.length; index += 1)
		sum += Math.abs(a[index] - b[index]);
	return sum / a.length;
};

export type FrameMatch = { pick: number | null; differences: number[] };

export const matchFrame = (
	shown: Uint8Array,
	candidates: Uint8Array[],
	expected: number,
): FrameMatch => {
	const differences = candidates.map((candidate) =>
		difference(shown, candidate),
	);
	const best = Math.min(...differences);
	const at = differences[expected];
	const pick =
		at !== undefined && at <= best + TIE && at <= LIMIT
			? expected
			: best <= LIMIT
				? differences.indexOf(best)
				: null;
	return { pick, differences };
};
