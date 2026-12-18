import { runOrThrow } from "../toolchain";

export const frameTimes = async (file: string, signal?: AbortSignal) => {
	const raw = await runOrThrow(
		[
			"ffprobe",
			"-v",
			"error",
			"-select_streams",
			"v:0",
			"-show_entries",
			"packet=pts_time",
			"-of",
			"csv=p=0",
			file,
		],
		signal,
	);
	return [
		...new Set(
			raw
				.split("\n")
				.map((line) => Number.parseFloat(line))
				.filter(Number.isFinite),
		),
	].sort((a, b) => a - b);
};

export const frameAt = (times: readonly number[], seconds: number) => {
	let [low, high] = [0, times.length - 1];
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (times[middle] <= seconds + 1e-6) low = middle;
		else high = middle - 1;
	}
	return Math.max(0, low);
};

export const seekPoint = (times: readonly number[], index: number) =>
	index <= 0 ? 0 : (times[index - 1] + times[index]) / 2;

export const millisecondsOf = (times: readonly number[], index: number) =>
	Math.round(times[index] * 1000);

const PRE_ROLL = 3;

const seconds = (value: number) => value.toFixed(6);

export const seekArgs = (source: string, at: number): string[] => {
	if (at <= 0) return ["-i", source];
	const before = Math.max(0, at - PRE_ROLL);
	return [
		...(before > 0 ? ["-ss", seconds(before)] : []),
		"-i",
		source,
		"-ss",
		seconds(at - before),
	];
};
