import { describe, expect, test } from "bun:test";
import {
	presentedIndex,
	repairPresented,
	REPAIR_MS,
	watchPresented,
	watchesFrames,
} from "../src/media/frame-presented";
import { shownTime } from "../src/media/frame-steps";
import { fakeClock } from "./field-draft-fixture";

const TIMES = Array.from({ length: 30 }, (_, index) => index / 10);

const fakeVideo = () => {
	const waiting = new Map<number, VideoFrameRequestCallback>();
	const seeks: number[] = [];
	let handle = 0;
	let time = 0;
	const video = {
		seeking: false,
		duration: 3,
		get currentTime() {
			return time;
		},
		set currentTime(value: number) {
			time = value;
			seeks.push(value);
		},
		requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
			handle += 1;
			waiting.set(handle, callback);
			return handle;
		},
		cancelVideoFrameCallback(id: number) {
			waiting.delete(id);
		},
	};
	const present = (mediaTime: number) => {
		const callbacks = [...waiting.values()];
		waiting.clear();
		for (const callback of callbacks)
			callback(0, { mediaTime } as VideoFrameCallbackMetadata);
	};
	return {
		video: video as unknown as HTMLVideoElement,
		raw: video,
		seeks,
		present,
		waiting: () => waiting.size,
	};
};

const frameOfTime = (seconds: number) => Math.floor(seconds * 10 + 1e-9);

describe("the frame the video presents", () => {
	test("is the frame whose start is nearest the presented media time", () => {
		expect(presentedIndex(TIMES, 0.6)).toBe(6);
		expect(presentedIndex(TIMES, 0.5999996)).toBe(6);
		expect(presentedIndex(TIMES, 0.6000004)).toBe(6);
		expect(presentedIndex(TIMES, 0)).toBe(0);
		expect(presentedIndex(TIMES, 2.9)).toBe(29);
	});

	test("is reported for every presented frame until the watch stops", () => {
		const { video, present, waiting } = fakeVideo();
		const seen: number[] = [];
		expect(watchesFrames(video)).toBe(true);
		const stop = watchPresented(video, TIMES, (index) => seen.push(index));
		present(0.5);
		present(0.6);
		expect(seen).toEqual([5, 6]);
		stop();
		expect(waiting()).toBe(0);
		present(0.7);
		expect(seen).toEqual([5, 6]);
	});

	test("a video without frame callbacks is not watched", () => {
		const element = { seeking: false } as unknown as HTMLVideoElement;
		expect(watchesFrames(element)).toBe(false);
	});
});

describe("a stale presented frame", () => {
	test("is sought again inside the wanted frame, a little apart each time", () => {
		const { video, seeks } = fakeVideo();
		const { clock, advance } = fakeClock();
		repairPresented(video, TIMES, 6, clock);
		advance(REPAIR_MS - 1);
		expect(seeks).toEqual([]);
		advance(1);
		advance(REPAIR_MS);
		expect(seeks.length).toBe(2);
		expect(seeks.map(frameOfTime)).toEqual([6, 6]);
		expect(new Set([...seeks, shownTime(TIMES, 6, 3)]).size).toBe(3);
	});

	test("waits while the video is still seeking", () => {
		const { video, raw, seeks } = fakeVideo();
		const { clock, advance } = fakeClock();
		raw.seeking = true;
		repairPresented(video, TIMES, 6, clock);
		advance(REPAIR_MS * 3);
		expect(seeks).toEqual([]);
		raw.seeking = false;
		advance(REPAIR_MS);
		expect(seeks.map(frameOfTime)).toEqual([6]);
	});

	test("stops when the wanted frame shows and gives up after a few tries", () => {
		const { video, seeks } = fakeVideo();
		const { clock, advance, pending } = fakeClock();
		const stop = repairPresented(video, TIMES, 6, clock);
		advance(REPAIR_MS);
		stop();
		advance(REPAIR_MS * 4);
		expect(seeks.length).toBe(1);
		expect(pending()).toBe(0);
		repairPresented(video, TIMES, 6, clock);
		advance(REPAIR_MS * 20);
		expect(seeks.length).toBe(7);
		expect(pending()).toBe(0);
	});
});
