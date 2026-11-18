import type { ResolvedPos } from "prosemirror-model";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "./block-selection";
import { rangeBetween } from "./block-selection-range";
import {
	bandSelection,
	startsMarquee,
	type Band,
} from "./block-selection-marquee";
import { clearBlocks } from "../chrome/block-selection-commands";

type Press = {
	x: number;
	y: number;
	scroll: number;
	inside: boolean;
	shift: boolean;
	marquee: boolean;
	active: boolean;
};

const MARQUEE_CLASS = "postkit-marquee";
const THRESHOLD = 5;
const SETTLE_MS = 1000;
const presses = new WeakMap<EditorView, Press>();
const settling = new WeakMap<EditorView, ReturnType<typeof setTimeout>>();

const settle = (view: EditorView, keep: boolean) => {
	clearTimeout(settling.get(view));
	settling.delete(view);
	if (keep)
		settling.set(
			view,
			setTimeout(() => settling.delete(view), SETTLE_MS),
		);
};

const inTable = ($anchor: ResolvedPos, $head: ResolvedPos) => {
	const depth = $anchor.sharedDepth($head.pos);
	for (let at = depth; at > 0; at -= 1)
		if ($anchor.node(at).type.name === "table") return true;
	return false;
};

const dragSelection = ($anchor: ResolvedPos, $head: ResolvedPos) => {
	if ($anchor.sameParent($head) || inTable($anchor, $head)) return null;
	const range = rangeBetween($anchor.doc, $anchor.pos, $head.pos);
	return range
		? BlockSelection.create($anchor.doc, range, $head.pos < $anchor.pos)
		: null;
};

const edges = (selection: Selection) => ({
	start: Selection.findFrom(selection.$from, 1)?.from ?? selection.from,
	end: Selection.findFrom(selection.$to, -1)?.to ?? selection.to,
});

const keepsBlocks = (
	selection: Selection,
	$anchor: ResolvedPos,
	$head: ResolvedPos,
) => {
	if (!isBlockSelection(selection)) return false;
	const { start, end } = edges(selection);
	const low = Math.min($anchor.pos, $head.pos);
	const high = Math.max($anchor.pos, $head.pos);
	return (
		low >= selection.from && low <= start && high >= end && high <= selection.to
	);
};

export const pointerSelection = (
	view: EditorView,
	$anchor: ResolvedPos,
	$head: ResolvedPos,
): Selection | null => {
	const press = presses.get(view);
	const { selection } = view.state;
	if (press?.active) return selection;
	if (settling.has(view) && isBlockSelection(selection)) return selection;
	if (press?.inside && !press.shift) return dragSelection($anchor, $head);
	return !press && keepsBlocks(selection, $anchor, $head) ? selection : null;
};

export type Marquee = { left: number; right: number } & Band;

type Painter = (marquee: Marquee | null) => void;

export const trackPointer = (view: EditorView, paint: Painter | null) => {
	const root = view.dom.ownerDocument;
	let frame: number | null = null;
	let point = { x: 0, y: 0 };
	const band = (press: Press): Marquee => {
		const top = press.y + press.scroll - window.scrollY;
		return {
			top: Math.min(top, point.y),
			bottom: Math.max(top, point.y),
			left: Math.min(press.x, point.x),
			right: Math.max(press.x, point.x),
		};
	};
	const edgeSpeed = () =>
		point.y < 48 ? -12 : point.y > window.innerHeight - 48 ? 12 : 0;
	const update = () => {
		frame = null;
		const press = presses.get(view);
		if (!press?.active) return;
		const speed = edgeSpeed();
		if (speed) {
			window.scrollBy(0, speed);
			frame = requestAnimationFrame(update);
		}
		const box = band(press);
		paint?.(box);
		const upward = point.y + window.scrollY < press.y + press.scroll;
		const next = bandSelection(view, box, upward);
		if (next && !next.eq(view.state.selection))
			view.dispatch(view.state.tr.setSelection(next));
	};
	const down = (event: MouseEvent) => {
		settle(view, false);
		const inside = view.dom.contains(event.target as Node);
		presses.set(view, {
			x: event.clientX,
			y: event.clientY,
			scroll: window.scrollY,
			inside: inside && event.target !== view.dom,
			shift: event.shiftKey,
			marquee: startsMarquee(view, event),
			active: false,
		});
		point = { x: event.clientX, y: event.clientY };
	};
	const move = (event: MouseEvent) => {
		const press = presses.get(view);
		if (!press?.marquee || !(event.buttons & 1)) return;
		point = { x: event.clientX, y: event.clientY };
		if (!press.active) {
			const far = Math.hypot(event.clientX - press.x, event.clientY - press.y);
			if (far < THRESHOLD) return;
			press.active = true;
			root.documentElement.classList.add(MARQUEE_CLASS);
			root.getSelection()?.removeAllRanges();
		}
		event.preventDefault();
		frame ??= requestAnimationFrame(update);
	};
	const up = () => {
		const press = presses.get(view);
		presses.delete(view);
		if (frame !== null) cancelAnimationFrame(frame);
		frame = null;
		root.documentElement.classList.remove(MARQUEE_CLASS);
		paint?.(null);
		settle(
			view,
			Boolean(press?.shift) && isBlockSelection(view.state.selection),
		);
		if (press?.active) view.focus();
		else if (press?.marquee && !view.dom.contains(root.activeElement))
			clearBlocks(view.state, view.dispatch);
	};
	const listeners = [
		["mousedown", down],
		["mousemove", move],
		["mouseup", up],
		["dragstart", up],
		["keydown", () => settle(view, false)],
	] as const;
	for (const [type, listener] of listeners)
		root.addEventListener(type, listener as EventListener, true);
	return () => {
		up();
		settle(view, false);
		for (const [type, listener] of listeners)
			root.removeEventListener(type, listener as EventListener, true);
	};
};
