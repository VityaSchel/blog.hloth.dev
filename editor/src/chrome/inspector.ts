import type { EditorView } from "prosemirror-view";
import { clampToColumn } from "./column";

export const SIDE_OFFSET = 12;
export const EDGE = 8;
const ROUNDING = 1;

type InspectorSide = "right" | "bottom";

export const inspectorSide = (box: DOMRect, width: number): InspectorSide =>
	box.right + SIDE_OFFSET + width + EDGE > window.innerWidth
		? "bottom"
		: "right";

const fitsBelow = (box: DOMRect, height: number) =>
	box.bottom + SIDE_OFFSET >= EDGE &&
	window.innerHeight - EDGE - SIDE_OFFSET - box.bottom >= height;

const fitsAbove = (box: DOMRect, height: number) =>
	box.top - SIDE_OFFSET - EDGE >= height &&
	box.top - SIDE_OFFSET <= window.innerHeight - EDGE;

const pinned = (box: DOMRect, height: number) => {
	const highest = EDGE - SIDE_OFFSET;
	const lowest = Math.max(
		highest,
		window.innerHeight - EDGE - SIDE_OFFSET - height,
	);
	const bottom = Math.min(Math.max(box.bottom, highest), lowest);
	const top = Math.min(box.top, bottom);
	return new DOMRect(box.left, top, box.width, bottom - top);
};

const beside = (box: DOMRect, height: number) => {
	const lowest = Math.max(EDGE, window.innerHeight - EDGE - height);
	const top = Math.min(Math.max(box.top, EDGE), lowest);
	return new DOMRect(box.left, top, box.width, box.height);
};

export const inspectorAnchor = (
	view: EditorView,
	element: Element,
	width: () => number,
	panel: () => HTMLElement | null,
) => ({
	getBoundingClientRect: () => {
		const box = clampToColumn(view, element.getBoundingClientRect());
		const height = (panel()?.offsetHeight ?? 0) + ROUNDING;
		if (inspectorSide(box, width()) === "right") return beside(box, height);
		return fitsBelow(box, height) || fitsAbove(box, height)
			? box
			: pinned(box, height);
	},
});

export const closeOnEscape = (view: EditorView, close: () => void) => {
	const onkeydown = (event: KeyboardEvent) => {
		if (event.key !== "Escape" || event.isComposing) return;
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest("[data-postkit-view]")) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		close();
	};
	view.dom.addEventListener("keydown", onkeydown, true);
	return () => view.dom.removeEventListener("keydown", onkeydown, true);
};
