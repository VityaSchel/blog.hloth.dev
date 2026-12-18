import { clockOf } from "./frame-client";

const FALLBACK_FRAME = 1 / 30;
const LAST_SHARE = 0.5;

export type FrameStep =
	| { kind: "frame"; delta: number }
	| { kind: "second"; delta: number }
	| { kind: "edge"; end: boolean }
	| { kind: "toggle" }
	| { kind: "apply" };

const frameLength = (times: readonly number[], index: number) =>
	index + 1 < times.length
		? times[index + 1] - times[index]
		: index > 0
			? times[index] - times[index - 1]
			: FALLBACK_FRAME;

export const timeWithin = (
	times: readonly number[],
	index: number,
	share: number,
	duration = Infinity,
) => {
	const start = times[index] ?? 0;
	const length = Math.min(
		frameLength(times, index),
		Math.max(0, duration - start),
	);
	return start + length * share;
};

export const shownTime = (
	times: readonly number[],
	index: number,
	duration = Infinity,
) => timeWithin(times, index, LAST_SHARE, duration);

export const frameOf = (times: readonly number[], seconds: number) => {
	let [low, high] = [0, times.length - 1];
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (times[middle] <= seconds + 1e-6) low = middle;
		else high = middle - 1;
	}
	return Math.max(0, low);
};

const clamp = (times: readonly number[], index: number) =>
	Math.min(Math.max(0, index), Math.max(0, times.length - 1));

export const step = (
	times: readonly number[],
	index: number,
	move: FrameStep,
) => {
	if (move.kind === "frame") return clamp(times, index + move.delta);
	if (move.kind === "edge") return move.end ? clamp(times, Infinity) : 0;
	if (move.kind !== "second") return index;
	const target = (times[index] ?? 0) + move.delta;
	const landed = frameOf(times, target);
	return clamp(
		times,
		landed === index ? index + Math.sign(move.delta) : landed,
	);
};

export const frameText = (times: readonly number[], index: number) =>
	`${clockOf(times[index] ?? 0)} · frame ${index + 1} of ${times.length}`;

const plain = (event: KeyboardEvent) =>
	!event.metaKey && !event.ctrlKey && !event.altKey;

export const keyStep = (
	event: KeyboardEvent,
	mac: boolean,
): FrameStep | null => {
	const mod = mac ? event.metaKey : event.ctrlKey;
	if (event.key === "Enter" && mod && !event.shiftKey && !event.altKey)
		return { kind: "apply" };
	if (!plain(event)) return null;
	const delta =
		event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
	if (delta)
		return event.shiftKey
			? { kind: "second", delta }
			: { kind: "frame", delta };
	if (event.shiftKey) return null;
	if (event.key === "Home" || event.key === "End")
		return { kind: "edge", end: event.key === "End" };
	if (event.key === " " || event.key === "k") return { kind: "toggle" };
	return null;
};
