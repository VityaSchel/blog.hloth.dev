import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { dropMode, type DropMode, type Placement } from "../chrome/drop-rules";
import { gapLocator, sameLine, type LocatedGap } from "../chrome/drop-cache";
import type { Rect } from "../chrome/geometry";
import { isInFootnotes } from "../footnotes";
import { dragMeter, type DragMeter } from "./drag-stats";
import { afterPaint, DEFER_CHROME } from "./after-paint";
import { rememberDrop } from "./drop-selection";
import { GUTTER } from "../chrome/hover";
import type { Point } from "../chrome/pointer-track";
import { planDrag, type DragPlan } from "../chrome/block-selection-drag";

type Session = {
	view: EditorView;
	doc: PmNode;
	source: number;
	move: DragPlan["move"];
	locate: (x: number, y: number) => LocatedGap | null;
	shown: LocatedGap | null;
	point: Point | null;
	frame: number | null;
	cancelled: boolean;
	meter: DragMeter;
};

export type ShownLine = {
	rect: Rect;
	placement: Placement;
	mode: DropMode | null;
};

type LineListener = (line: ShownLine | null) => void;

let session: Session | null = null;
let release: (() => void) | null = null;
const listeners = new Set<LineListener>();

export const watchDropLine = (listener: LineListener) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

const show = (active: Session, next: LocatedGap | null) => {
	if (sameLine(active.shown, next)) return;
	active.shown = next;
	active.meter.updated();
	const line = next && {
		rect: next.rect,
		placement: next.gap.placement,
		mode: dropMode(active.doc, active.source, next.gap.placement),
	};
	for (const listener of listeners) listener(line);
};

const inZone = (view: EditorView, { x, y }: Point) => {
	const box = view.dom.getBoundingClientRect();
	return (
		x >= box.left - GUTTER && x <= box.right && y >= box.top && y <= box.bottom
	);
};

const claim = (event: Event) => {
	event.preventDefault();
	event.stopPropagation();
};

const stale = (active: Session) =>
	active.cancelled || active.view.state.doc !== active.doc;

const cancelFrame = (active: Session) => {
	if (active.frame !== null) cancelAnimationFrame(active.frame);
	active.frame = null;
};

const flush = () => {
	const active = session;
	if (!active) return;
	active.frame = null;
	if (stale(active)) return show(active, null);
	const { point } = active;
	active.meter.frame(() =>
		show(active, point && active.locate(point.x, point.y)),
	);
};

const dragover = (event: DragEvent) => {
	const active = session;
	if (!active) return;
	active.meter.handler(() => {
		const point = { x: event.clientX, y: event.clientY };
		const inside = !stale(active) && inZone(active.view, point);
		if (inside) {
			claim(event);
			if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
		}
		active.point = inside ? point : null;
		active.frame ??= requestAnimationFrame(flush);
	});
};

const settle = (active: Session) => {
	cancelFrame(active);
	show(active, null);
	active.cancelled = true;
	active.meter.end();
};

const drop = (event: DragEvent) => {
	const active = session;
	if (!active) return;
	const { view, move, cancelled } = active;
	const point = { x: event.clientX, y: event.clientY };
	if (!cancelled && !inZone(view, point)) return;
	claim(event);
	const pending = active.frame !== null;
	const target = stale(active)
		? null
		: (active.shown ?? (pending ? active.locate(point.x, point.y) : null));
	settle(active);
	view.dragging = null;
	if (!target) return;
	const tr = move(view.state, target.gap.placement);
	if (tr) {
		view.dispatch(tr.setMeta(DEFER_CHROME, true));
		rememberDrop(view);
	}
	afterPaint(() => view.focus());
};

const keydown = (event: KeyboardEvent) => {
	if (!session || event.key !== "Escape") return;
	claim(event);
	settle(session);
};

const finish = () => {
	const active = session;
	session = null;
	release?.();
	if (!active) return;
	settle(active);
	active.view.dragging = null;
};

const LISTENERS = [
	["dragover", dragover],
	["drop", drop],
	["keydown", keydown],
	["dragend", finish],
] as const;

const listen = () => {
	for (const [type, handler] of LISTENERS)
		window.addEventListener(type, handler as EventListener, true);
	release = () => {
		for (const [type, handler] of LISTENERS)
			window.removeEventListener(type, handler as EventListener, true);
		release = null;
	};
};

export const startBlockDrag = (
	view: EditorView,
	pos: number,
	event: DragEvent,
) => {
	finish();
	if (isInFootnotes(view.state.doc, pos)) return false;
	const node = view.state.doc.nodeAt(pos);
	if (!node || !event.dataTransfer) return false;
	const plan = planDrag(view, pos, node, event.dataTransfer);
	if (!plan) return false;
	const meter = dragMeter();
	session = {
		view,
		doc: view.state.doc,
		source: plan.source,
		move: plan.move,
		locate: gapLocator(view, plan.placements, meter.measured),
		shown: null,
		point: null,
		frame: null,
		cancelled: false,
		meter,
	};
	listen();
	return true;
};

export const endBlockDrag = () => finish();
