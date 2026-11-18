import type { EditorView } from "prosemirror-view";
import { selectedBlocks } from "../plugins/block-selection";
import { boxOf } from "../plugins/block-selection-marquee";
import type { Marquee } from "../plugins/block-selection-pointer";

const INSET_X = 4;
const MIN_INSET_X = 2;
const INSET_Y = 2;
const EDGE = 4;
const GAP = 2;
const TINT = (share: number) =>
	`color-mix(in oklab, var(--ring) ${share}%, transparent)`;

const LOOKS = {
	block: {
		borderRadius: "6px",
		background: TINT(16),
		boxShadow: `inset 0 0 0 1px ${TINT(55)}`,
	},
	marquee: {
		borderRadius: "2px",
		background: TINT(8),
		boxShadow: `inset 0 0 0 1px ${TINT(60)}`,
	},
};

const piece = (
	look: keyof typeof LOOKS,
	{ left, top, right, bottom }: Marquee,
	origin: DOMRect,
) => {
	const element = document.createElement("div");
	element.className = `postkit-${look}-piece`;
	Object.assign(element.style, LOOKS[look], {
		position: "absolute",
		left: `${left - origin.left}px`,
		top: `${top - origin.top}px`,
		width: `${right - left}px`,
		height: `${bottom - top}px`,
	});
	return element;
};

const insetFor = (box: DOMRect) => {
	const width = document.documentElement.clientWidth;
	const room = Math.min(box.left - EDGE, width - EDGE - box.right);
	return Math.max(MIN_INSET_X, Math.min(INSET_X, room));
};

const separate = (boxes: Marquee[]) => {
	for (let index = 1; index < boxes.length; index += 1) {
		const above = boxes[index - 1];
		const below = boxes[index];
		if (below.top - above.bottom >= GAP || below.top < above.top) continue;
		const middle = (above.bottom + below.top) / 2;
		above.bottom = middle - GAP / 2;
		below.top = middle + GAP / 2;
	}
	return boxes;
};

const blockBoxes = (view: EditorView): Marquee[] => {
	const boxes = selectedBlocks(view.state.selection).flatMap(({ pos }) => {
		const box = boxOf(view.nodeDOM(pos));
		return box ? [box] : [];
	});
	const inset = Math.min(...boxes.map(insetFor));
	return separate(
		boxes.map((box) => ({
			left: box.left - inset,
			right: box.right + inset,
			top: box.top - INSET_Y,
			bottom: box.bottom + INSET_Y,
		})),
	);
};

export const blockSelectionOverlay = (view: EditorView) => {
	const layer = document.createElement("div");
	layer.className = "postkit-block-selection";
	layer.setAttribute("aria-hidden", "true");
	Object.assign(layer.style, {
		position: "absolute",
		inset: "0",
		zIndex: "var(--postkit-z-content)",
		pointerEvents: "none",
	});
	let marquee: Marquee | null = null;
	let frame: number | null = null;
	const host = () => view.dom.parentElement?.parentElement ?? null;
	const paint = () => {
		frame = null;
		const parent = host();
		if (!parent) return;
		if (layer.parentElement !== parent) parent.append(layer);
		const origin = parent.getBoundingClientRect();
		const pieces = blockBoxes(view).map((box) => piece("block", box, origin));
		if (marquee) pieces.push(piece("marquee", marquee, origin));
		layer.replaceChildren(...pieces);
		layer.dataset.count = String(pieces.length - (marquee ? 1 : 0));
	};
	const schedule = () => {
		frame ??= requestAnimationFrame(paint);
	};
	const resize = new ResizeObserver(schedule);
	resize.observe(view.dom);
	window.addEventListener("resize", schedule);
	return {
		schedule,
		marquee: (next: Marquee | null) => {
			marquee = next;
			schedule();
		},
		destroy: () => {
			if (frame !== null) cancelAnimationFrame(frame);
			resize.disconnect();
			window.removeEventListener("resize", schedule);
			layer.remove();
		},
	};
};
