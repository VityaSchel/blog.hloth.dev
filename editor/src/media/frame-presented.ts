import { frameOf, timeWithin } from "./frame-steps";

export const REPAIR_MS = 250;
const SHARES = [0.3, 0.7, 0.4, 0.6, 0.2, 0.8];

export type Clock = {
	set: (run: () => void, ms: number) => unknown;
	clear: (handle: unknown) => void;
};

const timers: Clock = {
	set: (run, ms) => setTimeout(run, ms),
	clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const presentedIndex = (times: readonly number[], mediaTime: number) => {
	const at = frameOf(times, mediaTime);
	const next = times[at + 1];
	return next !== undefined && next - mediaTime < mediaTime - times[at]
		? at + 1
		: at;
};

export const watchesFrames = (video: HTMLVideoElement) =>
	typeof video.requestVideoFrameCallback === "function";

export const watchPresented = (
	video: HTMLVideoElement,
	times: readonly number[],
	onFrame: (index: number) => void,
) => {
	let handle = 0;
	const seen: VideoFrameRequestCallback = (_now, frame) => {
		onFrame(presentedIndex(times, frame.mediaTime));
		handle = video.requestVideoFrameCallback(seen);
	};
	handle = video.requestVideoFrameCallback(seen);
	return () => video.cancelVideoFrameCallback(handle);
};

export const repairPresented = (
	video: HTMLVideoElement,
	times: readonly number[],
	index: number,
	clock: Clock = timers,
) => {
	let attempt = 0;
	let handle = clock.set(function retry() {
		if (attempt >= SHARES.length) return;
		if (!video.seeking)
			video.currentTime = timeWithin(
				times,
				index,
				SHARES[attempt++],
				video.duration,
			);
		handle = clock.set(retry, REPAIR_MS);
	}, REPAIR_MS);
	return () => clock.clear(handle);
};
