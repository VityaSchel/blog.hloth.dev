import "./dom";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { trackPointer, type Point } from "../src/chrome/pointer-track";
import { SCROLL_SETTLE_MS } from "../src/chrome/handle-visibility";

const real = {
	setTimeout: globalThis.setTimeout,
	clearTimeout: globalThis.clearTimeout,
	requestAnimationFrame: globalThis.requestAnimationFrame,
	cancelAnimationFrame: globalThis.cancelAnimationFrame,
	now: performance.now,
};

let now = 0;
let timers = new Map<number, () => void>();
let frames = new Map<number, FrameRequestCallback>();
let ids = 0;

const flush = <T>(queue: Map<number, T>, run: (item: T) => void) => {
	const pending = [...queue.values()];
	queue.clear();
	for (const item of pending) run(item);
};

beforeEach(() => {
	now = 0;
	timers = new Map();
	frames = new Map();
	globalThis.setTimeout = ((callback: () => void) => {
		timers.set(++ids, callback);
		return ids;
	}) as unknown as typeof setTimeout;
	globalThis.clearTimeout = ((id: number) =>
		timers.delete(id)) as unknown as typeof clearTimeout;
	globalThis.requestAnimationFrame = (callback) => {
		frames.set(++ids, callback);
		return ids;
	};
	globalThis.cancelAnimationFrame = (id) => frames.delete(id);
	performance.now = () => now;
});

afterEach(() => {
	globalThis.setTimeout = real.setTimeout;
	globalThis.clearTimeout = real.clearTimeout;
	globalThis.requestAnimationFrame = real.requestAnimationFrame;
	globalThis.cancelAnimationFrame = real.cancelAnimationFrame;
	performance.now = real.now;
});

const move = (x: number, y: number) =>
	document.body.dispatchEvent(
		new PointerEvent("pointermove", { clientX: x, clientY: y, bubbles: true }),
	);

test(`the grip comes back when the settle frame lands ${SCROLL_SETTLE_MS - 1} ms after the scroll`, () => {
	const points: (Point | null)[] = [];
	const tracker = trackPointer((point) => points.push(point));
	move(44, 446);
	now = 1000;
	window.dispatchEvent(new Event("scroll"));
	expect(points.at(-1)).toBeNull();
	flush(timers, (run) => run());
	now = 1000 + SCROLL_SETTLE_MS - 1;
	flush(frames, (run) => run(now));
	move(48, 446);
	expect(points.at(-1)).toEqual({ x: 48, y: 446 });
	tracker.stop();
});

test("a settle armed before a newer scroll keeps the grip hidden", () => {
	const points: (Point | null)[] = [];
	const tracker = trackPointer((point) => points.push(point));
	move(44, 446);
	now = 1000;
	window.dispatchEvent(new Event("scroll"));
	flush(timers, (run) => run());
	now = 1100;
	window.dispatchEvent(new Event("scroll"));
	now = 1200;
	flush(frames, (run) => run(now));
	move(48, 446);
	expect(points.at(-1)).toBeNull();
	flush(timers, (run) => run());
	now = 1250;
	flush(frames, (run) => run(now));
	expect(points.at(-1)).toEqual({ x: 48, y: 446 });
	tracker.stop();
});
