import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { lockedChromeRoot } from "../plugins/component-lock";
import { blockDepth, isContainer, isListItem, isSlotted } from "./block-scope";
import { frameBox, relativeRect, type Rect } from "./geometry";
import { clampToColumn } from "./column";
import { handleCenter } from "./line-center";
import { boxOf, outsideSlot, slottedAround } from "./slot-box";
import { draggableHost, pointsElsewhere, stillAt } from "./hover-targets";
import type { Point } from "./pointer-track";
import { GRIP_EDGE_MIN, GRIP_GAP } from "./gutter-layout";
import { gutterEdge, sideGrip } from "./side-grip";

export type HoverAnchor = {
	pos: number;
	node: PmNode;
	rect: Rect;
	line: number;
	gutter: number;
	edge?: boolean;
};

export const GUTTER = 80;
const TABLE_CLEARANCE = 12;

type Coords = { pos: number; inside: number };
type Child = { pos: number; index: number; gap: number };

const chromeHit = (view: EditorView, x: number, y: number, at: Coords) => {
	const root = lockedChromeRoot(view.dom.ownerDocument.elementFromPoint(x, y));
	if (!root?.classList.contains("postkit-component")) return null;
	if (at.inside >= 0 && view.nodeDOM(at.inside) === root) return at.inside;
	const $pos = view.state.doc.resolve(at.pos);
	for (let depth = $pos.depth; depth > 0; depth -= 1)
		if (view.nodeDOM($pos.before(depth)) === root) return $pos.before(depth);
	return null;
};

const childAt = (
	view: EditorView,
	parent: PmNode,
	start: number,
	y: number,
) => {
	let best: Child | null = null;
	parent.forEach((_child, offset, index) => {
		const box = boxOf(view, start + offset);
		if (!box) return;
		const gap = y < box.top ? box.top - y : Math.max(0, y - box.bottom);
		if (!best || gap < best.gap) best = { pos: start + offset, index, gap };
	});
	return best as Child | null;
};

const holdsBlocks = (node: PmNode) =>
	isContainer(node) ||
	isListItem(node) ||
	(isSlotted(node) && node.childCount > 0);

const refine = (view: EditorView, pos: number, y: number): number => {
	const node = view.state.doc.nodeAt(pos);
	if (!node || !holdsBlocks(node)) return pos;
	if (isSlotted(node) && outsideSlot(view, pos, y)) return pos;
	const child = childAt(view, node, pos + 1, y);
	if (!child) return pos;
	const leads = child.index === 0 && !isContainer(node.child(0));
	return isListItem(node) && leads ? pos : refine(view, child.pos, y);
};

const blockAt = (view: EditorView, x: number, y: number): number | null => {
	const at = view.posAtCoords({ left: x, top: y });
	if (!at) return null;
	const chrome = chromeHit(view, x, y, at);
	if (chrome !== null) return chrome;
	const { doc } = view.state;
	const $pos = doc.resolve(Math.min(at.pos, doc.content.size));
	if ($pos.depth > 0) return refine(view, $pos.before(blockDepth($pos)), y);
	if (at.inside >= 0) return refine(view, at.inside, y);
	const child = childAt(view, doc, 0, y);
	return child ? refine(view, child.pos, y) : null;
};

type Measured = { anchor: HoverAnchor; block: DOMRect; raw: DOMRect };

export const measure = (view: EditorView, pos: number): Measured | null => {
	const node = view.state.doc.nodeAt(pos);
	const box = boxOf(view, pos);
	if (!node || !box) return null;
	const side = sideGrip(view, pos, box);
	const block = side?.box ?? clampToColumn(view, box);
	const frame = frameBox(view);
	const edge = side?.edge ?? gutterEdge(view, pos);
	const gutter = (edge ?? block.left) - frame.left;
	const rect = relativeRect(block, frame);
	const anchor = {
		pos,
		node,
		rect: isListItem(node)
			? { ...rect, left: Math.min(rect.left, gutter) }
			: rect,
		gutter,
		line: (side?.line ?? handleCenter(view, pos, node)) - frame.top,
	};
	return { anchor, block, raw: box };
};

const inCorridor = (view: EditorView, x: number, { anchor, raw }: Measured) =>
	x >= Math.min(raw.left, frameBox(view).left + anchor.gutter - GUTTER);

const heldBottom = (view: EditorView, { anchor, block }: Measured) =>
	isListItem(anchor.node) && anchor.node.childCount > 1
		? (boxOf(view, anchor.pos + 1)?.bottom ?? block.bottom)
		: block.bottom;

const heldAnchor = (
	view: EditorView,
	x: number,
	y: number,
	previous: HoverAnchor | null,
): HoverAnchor | null => {
	if (!previous || !stillAt(view.state.doc, previous.pos, previous.node))
		return null;
	const held = measure(view, previous.pos);
	if (!held || y < held.block.top || y > heldBottom(view, held)) return null;
	return x < held.block.left && inCorridor(view, x, held) ? held.anchor : null;
};

const hitAt = (view: EditorView, x: number, y: number) => {
	const box = view.dom.getBoundingClientRect();
	if (y < box.top || y > box.bottom) return null;
	if (x < box.left - GUTTER || x > box.right) return null;
	return (
		blockAt(view, Math.min(Math.max(x, box.left + 1), box.right - 1), y) ??
		blockAt(view, (box.left + box.right) / 2, y)
	);
};

const enclosingHit = (view: EditorView, pos: number, y: number) => {
	const $pos = view.state.doc.resolve(pos);
	for (let depth = $pos.depth; depth > 0; depth -= 1) {
		const node = $pos.node(depth);
		const box = boxOf(view, $pos.before(depth));
		if (!holdsBlocks(node) || !box || y < box.top || y > box.bottom) continue;
		if (isSlotted(node) && outsideSlot(view, $pos.before(depth), y))
			return $pos.before(depth);
		const child = childAt(view, node, $pos.start(depth), y);
		return child ? refine(view, child.pos, y) : null;
	}
	return null;
};

const blockAtCoords = (
	view: EditorView,
	x: number,
	y: number,
	previous: HoverAnchor | null,
): HoverAnchor | null => {
	const held = heldAnchor(view, x, y, previous);
	const hit = hitAt(view, x, y);
	if (held && !pointsElsewhere(view, held.pos, hit, x, y)) return held;
	if (hit === null) return null;
	let measured = measure(view, hit);
	if (measured && (y < measured.block.top || y > measured.block.bottom)) {
		const enclosing = enclosingHit(view, hit, y);
		measured = enclosing === null ? null : measure(view, enclosing);
	}
	if (measured && x > measured.block.right) {
		const around = slottedAround(view, measured.anchor.pos, x, y);
		measured = around === null ? null : measure(view, around);
	}
	if (!measured) return null;
	const host = draggableHost(view.state.doc, measured.anchor.pos);
	if (host !== measured.anchor.pos) measured = measure(view, host);
	return measured && inCorridor(view, x, measured) ? measured.anchor : null;
};

export const hoverTracker = () => {
	let current: HoverAnchor | null = null;
	return (view: EditorView, point: Point | null) =>
		(current = point ? blockAtCoords(view, point.x, point.y, current) : null);
};

const handleClearance = (node: PmNode) =>
	node.type.name === "table" ? TABLE_CLEARANCE : 0;

export const gutterLeft = (
	view: EditorView,
	width: number,
	anchor: HoverAnchor,
) =>
	Math.max(
		GRIP_EDGE_MIN - frameBox(view).left,
		anchor.gutter - GRIP_GAP - width - handleClearance(anchor.node),
	);
