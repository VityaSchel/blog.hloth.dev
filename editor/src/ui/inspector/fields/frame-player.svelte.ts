import {
	frameOf,
	shownTime,
	step as stepFrom,
	type FrameStep,
} from "../../../media/frame-steps";
import {
	repairPresented,
	watchesFrames,
	watchPresented,
} from "../../../media/frame-presented";

export type PickedFrame = {
	index: number;
	time: number;
	preview: string | null;
};

const PREVIEW_HEIGHT = 64;
const SETTLE_MS = 2000;

const capture = (video: HTMLVideoElement) => {
	if (!video.videoWidth || !video.videoHeight) return null;
	const canvas = document.createElement("canvas");
	canvas.height = PREVIEW_HEIGHT;
	canvas.width = Math.round(
		(PREVIEW_HEIGHT * video.videoWidth) / video.videoHeight,
	);
	try {
		canvas
			.getContext("2d")
			?.drawImage(video, 0, 0, canvas.width, canvas.height);
		return canvas.toDataURL("image/jpeg", 0.8);
	} catch {
		return null;
	}
};

export const framePlayer = () => {
	let video = $state<HTMLVideoElement | null>(null);
	let times = $state<number[] | null>(null);
	let index = $state(0);
	let playing = $state(false);
	let loaded = $state(false);
	let shown = $state<number | null>(null);
	const watching = $derived(video !== null && watchesFrames(video));
	const settled = () => !watching || playing || !times || shown === index;

	$effect(() => {
		if (!video || !times || playing || !loaded) return;
		const target = shownTime(times, index, video.duration);
		if (Math.abs(video.currentTime - target) > 1e-4) video.currentTime = target;
	});

	$effect(() => {
		const element = video;
		const list = times;
		if (!element || !list || !watching) return;
		return watchPresented(element, list, (at) => (shown = at));
	});

	$effect(() => {
		if (!video || !times || playing || !loaded || settled()) return;
		return repairPresented(video, times, index);
	});

	$effect(() => {
		const element = video;
		const list = times;
		if (!playing || !element || !list) return;
		let frame = 0;
		const follow = () => {
			index = frameOf(list, element.currentTime);
			frame = requestAnimationFrame(follow);
		};
		follow();
		return () => cancelAnimationFrame(frame);
	});

	let picking = false;
	const settle = () => {
		const started = performance.now();
		return new Promise<void>((resolve) => {
			const check = () =>
				settled() || performance.now() - started > SETTLE_MS
					? resolve()
					: requestAnimationFrame(check);
			check();
		});
	};

	const pause = () => {
		if (!playing || !video || !times) return;
		video.pause();
		playing = false;
		index = frameOf(times, video.currentTime);
	};

	return {
		get video() {
			return video;
		},
		set video(element: HTMLVideoElement | null) {
			video = element;
		},
		get times() {
			return times;
		},
		get index() {
			return index;
		},
		get playing() {
			return playing;
		},
		get ready() {
			return loaded && times !== null;
		},
		get settled() {
			return settled();
		},
		reset() {
			times = null;
			shown = null;
			loaded = playing = false;
			index = 0;
		},
		load(list: number[], current: number) {
			times = list;
			index = Math.min(Math.max(0, current), list.length - 1);
		},
		loaded: () => (loaded = true),
		ended: () => {
			playing = false;
			if (times) index = times.length - 1;
		},
		pause,
		scrub(value: number) {
			pause();
			index = value;
		},
		async toggle() {
			if (!video || !times) return;
			if (playing) return pause();
			if (index >= times.length - 1) index = 0;
			video.currentTime = shownTime(times, index, video.duration);
			playing = true;
			await video.play().catch(() => (playing = false));
		},
		move(step: FrameStep) {
			if (!times) return;
			pause();
			index = stepFrom(times, index, step);
		},
		pick(): PickedFrame | null {
			if (!times || !loaded || !video) return null;
			pause();
			return { index, time: times[index], preview: capture(video) };
		},
		async pickShown() {
			if (picking) return null;
			picking = true;
			await settle();
			picking = false;
			return this.pick();
		},
	};
};
