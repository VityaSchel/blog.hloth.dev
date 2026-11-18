export type Point = { x: number; y: number };

let resting: Point | null = null;
let onChrome = false;

export const restingPointer = () => resting;

export const pointerOnChrome = () => onChrome;

export const trackPointer = (onpoint: (point: Point | null) => void) => {
	const report = (point: Point | null) => onpoint((resting = point));
	const track = (event: PointerEvent) => {
		const over = event.target instanceof Element ? event.target : null;
		onChrome = Boolean(over?.closest(".postkit-chrome"));
		if (onChrome) return;
		report({ x: event.clientX, y: event.clientY });
	};
	const rest = () => {
		onChrome = false;
		report(null);
	};
	document.addEventListener("pointermove", track, true);
	document.addEventListener("keydown", rest, true);
	return () => {
		document.removeEventListener("pointermove", track, true);
		document.removeEventListener("keydown", rest, true);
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
