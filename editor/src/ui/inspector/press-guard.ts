export const BURST_MS = 500;
export const BURST_PX = 8;

export const PANEL = "[data-postkit-inspector]";
const MOUSE_EVENTS = ["mousedown", "click", "dblclick"] as const;

export type Press = { x: number; y: number; at: number; inside: boolean };

export const continuesBurst = (before: Press, next: Press) =>
	next.at - before.at <= BURST_MS &&
	Math.hypot(next.x - before.x, next.y - before.y) <= BURST_PX;

let last: Press | null = null;

const pressOf = (event: PointerEvent): Press => ({
	x: event.clientX,
	y: event.clientY,
	at: event.timeStamp,
	inside: event.target instanceof Element && !!event.target.closest(PANEL),
});

export const trackPresses = (doc: Document) => {
	const onpointerdown = (event: PointerEvent) => {
		const next = pressOf(event);
		const burst = last && continuesBurst(last, next);
		last = burst ? { ...next, inside: last!.inside } : next;
	};
	doc.addEventListener("pointerdown", onpointerdown, true);
	return () => {
		last = null;
		doc.removeEventListener("pointerdown", onpointerdown, true);
	};
};

export const guardPresses = (root: HTMLElement) => {
	let stray = false;
	const onpointerdown = (event: PointerEvent) => {
		stray = last !== null && !last.inside;
		if (stray) event.stopPropagation();
	};
	const onmouse = (event: MouseEvent) => {
		if (!stray || event.detail === 0) return;
		event.preventDefault();
		event.stopPropagation();
	};
	root.addEventListener("pointerdown", onpointerdown, true);
	for (const type of MOUSE_EVENTS) root.addEventListener(type, onmouse, true);
	return () => {
		root.removeEventListener("pointerdown", onpointerdown, true);
		for (const type of MOUSE_EVENTS)
			root.removeEventListener(type, onmouse, true);
	};
};
