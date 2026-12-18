import { expect, test } from "bun:test";
import { ready, type ReadyEnv } from "../src/gallery/ready";

const env = (renders: number[], animations: number[] = []) => {
	let time = 0;
	let frames = 0;
	const decoded: string[] = [];
	const value = (list: number[]) =>
		list[Math.min(frames, list.length - 1)] ?? 0;
	const fake: ReadyEnv = {
		fonts: async () => decoded.push("fonts"),
		images: () => [
			{ decode: async () => void decoded.push("a") },
			{ decode: () => Promise.reject(new Error("broken")) },
		],
		pendingRenders: () => value(renders),
		animations: () => value(animations),
		frame: async () => {
			frames += 1;
			time += 16;
		},
		now: () => time,
	};
	return { fake, frames: () => frames, decoded };
};

test("ready waits for fonts, images, renders and two quiet frames", async () => {
	const { fake, frames, decoded } = env([2, 1, 1, 0]);
	const report = await ready(fake);
	expect(report).toEqual({
		ok: true,
		waitedMs: 64,
		pendingRenders: 0,
		animations: 0,
	});
	expect(frames()).toBe(4);
	expect(decoded).toEqual(["fonts", "a"]);
});

test("a running animation restarts the quiet count", async () => {
	const { fake, frames } = env([0], [0, 0, 1, 0]);
	expect((await ready(fake)).ok).toBe(true);
	expect(frames()).toBe(4);
});

test("ready reports what is still pending at the timeout", async () => {
	const { fake } = env([3]);
	const report = await ready(fake, 100);
	expect(report.ok).toBe(false);
	expect(report.pendingRenders).toBe(3);
});
