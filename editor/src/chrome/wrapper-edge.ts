import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { isWrapper } from "./block-scope";
import { frameBox, within } from "./geometry";
import { GUTTER, hoverTracker, measure, type HoverAnchor } from "./hover";
import { contains, stillAt } from "./hover-targets";
import { pointerOnChrome, type Point } from "./pointer-track";
import { boxOf } from "./slot-box";

const EDGE = 12;
const STEP = 64;
const DWELL = 200;
const ROOTED = new Set(["carousel", "panorama"]);

type Strip = { left: number; right: number };

let measurer: CanvasRenderingContext2D | null = null;

const textWidth = (text: string, font: string) => {
	measurer ??= document.createElement("canvas").getContext("2d");
	if (!measurer) return 0;
	measurer.font = font;
	return measurer.measureText(text).width;
};

const markerText = (list: PmNode) =>
	list.attrs.ordered
		? `${Number(list.attrs.start ?? 1) + list.childCount - 1}. `
		: "• ";

const markerLeft = (view: EditorView, pos: number, list: PmNode) => {
	const item = view.nodeDOM(pos + 1);
	if (!(item instanceof HTMLElement)) return null;
	const font = getComputedStyle(item).font;
	return item.getBoundingClientRect().left - textWidth(markerText(list), font);
};

const edgeStrip = (
	view: EditorView,
	pos: number,
	node: PmNode,
	box: DOMRect,
): Strip => {
	const marker = node.type.name === "list" ? markerLeft(view, pos, node) : null;
	if (marker === null) return { left: box.left, right: box.left + EDGE };
	return {
		left: Math.min(box.left, marker - EDGE),
		right: Math.max(box.left + EDGE, marker),
	};
};

const edgeWrapper = (view: EditorView, x: number, y: number): number | null => {
	let found: number | null = null;
	view.state.doc.descendants((node, pos) => {
		if (found !== null || node.isTextblock) return false;
		if (!isWrapper(node)) return true;
		const box = boxOf(view, pos);
		if (!box || y < box.top || y > box.bottom) return false;
		const strip = edgeStrip(view, pos, node, box);
		if (x >= strip.left && x <= strip.right) found = pos;
		return found === null;
	});
	return found;
};

const hits = (box: DOMRect | null, { x, y }: Point) =>
	box !== null && within(box, x, y);

const rootedAt = (view: EditorView, point: Point): number | null => {
	let found: number | null = null;
	view.state.doc.descendants((node, pos) => {
		if (found !== null || node.isTextblock) return false;
		if (!ROOTED.has(node.type.name)) return true;
		if (!hits(boxOf(view, pos), point)) return false;
		let onChild = false;
		node.forEach((_child, offset) => {
			onChild ||= hits(boxOf(view, pos + 1 + offset), point);
		});
		if (!onChild) found = pos;
		return false;
	});
	return found;
};

const anchorAt = (view: EditorView, pos: number): HoverAnchor | null => {
	const measured = measure(view, pos);
	return (
		measured && { ...measured.anchor, edge: isWrapper(measured.anchor.node) }
	);
};

export const relocated = (
	doc: PmNode,
	anchor: Pick<HoverAnchor, "pos" | "node">,
) => {
	if (stillAt(doc, anchor.pos, anchor.node)) return anchor.pos;
	let found: number | null = null;
	doc.descendants((node, pos) => {
		if (node !== anchor.node) return !node.isTextblock;
		const nearer =
			found === null ||
			Math.abs(pos - anchor.pos) < Math.abs(found - anchor.pos);
		if (nearer) found = pos;
		return false;
	});
	return found;
};

const remeasured = (view: EditorView, anchor: HoverAnchor | null) => {
	const pos = anchor && relocated(view.state.doc, anchor);
	const measured = pos === null ? null : measure(view, pos);
	return measured && { ...measured.anchor, edge: anchor!.edge };
};

const stillHeld = (view: EditorView, held: HoverAnchor, point: Point) => {
	if (!stillAt(view.state.doc, held.pos, held.node)) return false;
	const box = boxOf(view, held.pos);
	if (!box || point.y < box.top || point.y > box.bottom) return false;
	const corridor = frameBox(view).left + held.gutter - GUTTER;
	const strip = edgeStrip(view, held.pos, held.node, box);
	return point.x >= corridor && point.x <= strip.right;
};

export const travelsToHandle = (
	from: Point | null,
	to: Point,
	row: { top: number; bottom: number } | null,
) =>
	from !== null &&
	row !== null &&
	to.x <= from.x &&
	Math.hypot(from.x - to.x, from.y - to.y) <= STEP &&
	to.y >= row.top &&
	to.y <= row.bottom;

const rowOf = (view: EditorView, anchor: HoverAnchor | null) => {
	if (!anchor || anchor.edge) return null;
	const top = frameBox(view).top;
	return { top: anchor.rect.top + top, bottom: anchor.rect.bottom + top };
};

export const edgeHoverTracker = (onsettle: () => void) => {
	const track = hoverTracker();
	let held: HoverAnchor | null = null;
	let shown: HoverAnchor | null = null;
	let last: Point | null = null;
	let from: Point | null = null;
	let movedAt = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const travelling = (view: EditorView, edge: number, point: Point) => {
		if (shown === null || !contains(view.state.doc, edge, shown.pos))
			return false;
		if (performance.now() - movedAt >= DWELL) return false;
		if (!travelsToHandle(from, point, rowOf(view, shown))) return false;
		clearTimeout(timer);
		timer = setTimeout(onsettle, DWELL);
		return true;
	};
	const fresh = (view: EditorView, point: Point) => {
		const edge = edgeWrapper(view, point.x, point.y);
		if (edge === null) return rootedAt(view, point);
		return travelling(view, edge, point) ? null : edge;
	};
	let resting = false;
	return (view: EditorView, point: Point | null) => {
		resting &&= Boolean(point) && pointerOnChrome();
		if (point && pointerOnChrome() && (shown || resting)) {
			const kept = remeasured(view, shown);
			resting = true;
			held = held && kept;
			return (shown = kept);
		}
		const base = track(view, point);
		if (!point) return (shown = held = last = from = null);
		if (!last || point.x !== last.x || point.y !== last.y) {
			[from, last] = [last, point];
			movedAt = performance.now();
		}
		const pos =
			held && stillHeld(view, held, point) ? held.pos : fresh(view, point);
		held = pos === null ? null : anchorAt(view, pos);
		shown = held ?? base;
		return shown;
	};
};
