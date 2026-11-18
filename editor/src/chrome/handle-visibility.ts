import type { Point } from "./pointer-track";

export const MOVE_TO_SHOW = 4;
export const SCROLL_SETTLE_MS = 150;

const MODIFIERS = new Set([
	"Shift",
	"Control",
	"Alt",
	"AltGraph",
	"Meta",
	"CapsLock",
	"Fn",
	"OS",
]);

export type Visibility = {
	point: Point | null;
	typedAt: Point | null;
	typed: boolean;
	scrolledAt: number | null;
	marquee: boolean;
};

export type VisibilityEvent =
	| { type: "move"; point: Point }
	| { type: "key"; key: string }
	| { type: "blockMode" }
	| { type: "scroll"; at: number }
	| { type: "settle"; at: number }
	| { type: "marquee" }
	| { type: "release" };

export const initialVisibility: Visibility = {
	point: null,
	typedAt: null,
	typed: false,
	scrolledAt: null,
	marquee: false,
};

export const isModifierKey = (key: string) => MODIFIERS.has(key);

const movedFar = (from: Point | null, to: Point) =>
	!from || Math.hypot(to.x - from.x, to.y - from.y) >= MOVE_TO_SHOW;

export const reduceVisibility = (
	state: Visibility,
	event: VisibilityEvent,
): Visibility => {
	switch (event.type) {
		case "move":
			return {
				...state,
				point: event.point,
				typed: state.typed && !movedFar(state.typedAt, event.point),
			};
		case "key":
			return isModifierKey(event.key)
				? state
				: { ...state, typed: true, typedAt: state.point };
		case "blockMode":
			return { ...state, typed: true, typedAt: state.point };
		case "scroll":
			return { ...state, scrolledAt: event.at };
		case "settle":
			return state.scrolledAt !== null &&
				event.at - state.scrolledAt >= SCROLL_SETTLE_MS
				? { ...state, scrolledAt: null }
				: state;
		case "marquee":
			return { ...state, marquee: true };
		case "release":
			return { ...state, marquee: false };
	}
};

export const hoverPoint = (state: Visibility) =>
	state.typed || state.marquee || state.scrolledAt !== null
		? null
		: state.point;
