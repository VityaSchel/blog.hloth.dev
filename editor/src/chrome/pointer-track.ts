import {
	hoverPoint,
	initialVisibility,
	isModifierKey,
	reduceVisibility,
	SCROLL_SETTLE_MS,
	type Visibility,
	type VisibilityEvent,
} from "./handle-visibility";

export type Point = { x: number; y: number };

const MARQUEE = "postkit-marquee";
const SCROLLING = "data-postkit-scrolling";

let resting: Point | null = null;
let onChrome = false;

export const restingPointer = () => resting;

export const pointerOnChrome = () => onChrome;

const marquee = () => document.documentElement.classList.contains(MARQUEE);

export const trackPointer = (onpoint: (point: Point | null) => void) => {
	let state: Visibility = initialVisibility;
	let settle: ReturnType<typeof setTimeout> | undefined;
	let frame: number | undefined;
	const dispatch = (event: VisibilityEvent) => {
		const before = hoverPoint(state);
		state = reduceVisibility(state, event);
		const after = hoverPoint(state);
		if (after !== before) onpoint((resting = after));
	};
	const track = (event: PointerEvent) => {
		if (event.buttons & 1 && marquee()) dispatch({ type: "marquee" });
		const over = event.target instanceof Element ? event.target : null;
		onChrome = Boolean(over?.closest(".postkit-chrome"));
		if (onChrome) return;
		dispatch({ type: "move", point: { x: event.clientX, y: event.clientY } });
	};
	const release = () => dispatch({ type: "release" });
	const key = (event: KeyboardEvent) => {
		onChrome &&= isModifierKey(event.key);
		dispatch({ type: "key", key: event.key });
	};
	const scroll = () => {
		document.documentElement.setAttribute(SCROLLING, "");
		const scrolledAt = performance.now();
		dispatch({ type: "scroll", at: scrolledAt });
		clearTimeout(settle);
		settle = setTimeout(() => {
			if (frame !== undefined) cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				frame = undefined;
				document.documentElement.removeAttribute(SCROLLING);
				dispatch({ type: "settle", scrolledAt });
			});
		}, SCROLL_SETTLE_MS);
	};
	const listeners = [
		["pointermove", track],
		["pointerup", release],
		["keydown", key],
	] as const;
	for (const [name, listener] of listeners)
		document.addEventListener(name, listener as EventListener, true);
	window.addEventListener("scroll", scroll, { capture: true, passive: true });
	return {
		blockMode: () => dispatch({ type: "blockMode" }),
		stop: () => {
			document.documentElement.removeAttribute(SCROLLING);
			clearTimeout(settle);
			if (frame !== undefined) cancelAnimationFrame(frame);
			for (const [name, listener] of listeners)
				document.removeEventListener(name, listener as EventListener, true);
			window.removeEventListener("scroll", scroll, { capture: true });
		},
	};
};

export const ignoreOpenTrigger = (event: Event) => {
	const target = event.target;
	if (
		target instanceof Element &&
		target.closest('[data-popover-trigger][aria-expanded="true"]')
	)
		event.preventDefault();
};
