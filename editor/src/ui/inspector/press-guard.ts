import { afterPaint } from "../../plugins/after-paint";

export const BURST_MS = 500;
export const BURST_PX = 8;

export const PANEL = "[data-postkit-inspector]";
const MOUSE_EVENTS = ["mousedown", "click", "dblclick"] as const;

export type Press = { x: number; y: number; at: number; inside: boolean };

const near = (before: Press, next: Press) =>
	Math.hypot(next.x - before.x, next.y - before.y) <= BURST_PX;

let last: Press | null = null;
let before: Press | null = null;
let shownAt = -Infinity;

const continues = (next: Press) =>
	last !== null &&
	near(last, next) &&
	next.at - Math.max(last.at, shownAt) <= BURST_MS;

const pressOf = (event: PointerEvent): Press => ({
	x: event.clientX,
	y: event.clientY,
	at: event.timeStamp,
	inside: event.target instanceof Element && !!event.target.closest(PANEL),
});

export const trackPresses = (doc: Document) => {
	const onpointerdown = (event: PointerEvent) => {
		const next = pressOf(event);
		const inside = continues(next) ? last!.inside : next.inside;
		before = last;
		last = { ...next, inside };
	};
	const onmousedown = (event: MouseEvent) => {
		if (event.detail > 1 && before && last && near(before, last))
			last = { ...last, inside: before.inside };
	};
	doc.addEventListener("pointerdown", onpointerdown, true);
	doc.addEventListener("mousedown", onmousedown, true);
	return () => {
		last = before = null;
		doc.removeEventListener("pointerdown", onpointerdown, true);
		doc.removeEventListener("mousedown", onmousedown, true);
	};
};

export const guardPresses = (
	root: HTMLElement,
	now = () => performance.now(),
) => {
	let stray = false;
	const show = () => (shownAt = now());
	show();
	const frame = afterPaint(show);
	const judge = () => (stray = last !== null && !last.inside);
	const onpointerdown = (event: PointerEvent) => {
		if (judge()) event.stopPropagation();
	};
	const onmouse = (event: MouseEvent) => {
		if (event.type === "mousedown") judge();
		if (!stray || event.detail === 0) return;
		event.preventDefault();
		event.stopPropagation();
	};
	root.addEventListener("pointerdown", onpointerdown, true);
	for (const type of MOUSE_EVENTS) root.addEventListener(type, onmouse, true);
	return () => {
		cancelAnimationFrame(frame);
		root.removeEventListener("pointerdown", onpointerdown, true);
		for (const type of MOUSE_EVENTS)
			root.removeEventListener(type, onmouse, true);
	};
};
