import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { Placement } from "./drop-rules";
import { measureGaps, type DropGap } from "./drop-gaps";
import { pickGap } from "./drop-pick";
import { frameBox, relativeRect, type Rect } from "./geometry";

type Snapshot = {
	doc: PmNode;
	gaps: DropGap[];
	dom: DOMRect;
	frame: DOMRect;
};

export type LocatedGap = { gap: DropGap; rect: Rect };

const TOLERANCE = 0.5;

const differs = (a: number, b: number) => Math.abs(a - b) > TOLERANCE;

const resized = (before: DOMRect, after: DOMRect) =>
	differs(before.width, after.width) || differs(before.height, after.height);

const shifted = (snapshot: Snapshot, dom: DOMRect, frame: DOMRect) =>
	differs(snapshot.dom.top - snapshot.frame.top, dom.top - frame.top) ||
	differs(snapshot.dom.left - snapshot.frame.left, dom.left - frame.left);

const sameRect = (a: Rect, b: Rect) =>
	a.left === b.left &&
	a.top === b.top &&
	a.right === b.right &&
	a.bottom === b.bottom;

export const sameLine = (a: LocatedGap | null, b: LocatedGap | null) =>
	a === b ||
	(a !== null &&
		b !== null &&
		a.gap.placement === b.gap.placement &&
		sameRect(a.rect, b.rect));

export const gapLocator = (
	view: EditorView,
	placements: Placement[],
	onmeasure: () => void,
) => {
	let snapshot: Snapshot | null = null;
	const current = (dom: DOMRect, frame: DOMRect): Snapshot => {
		if (
			snapshot &&
			snapshot.doc === view.state.doc &&
			!resized(snapshot.dom, dom) &&
			!shifted(snapshot, dom, frame)
		)
			return snapshot;
		onmeasure();
		const gaps = measureGaps(view, placements);
		return (snapshot = { doc: view.state.doc, gaps, dom, frame });
	};
	return (x: number, y: number): LocatedGap | null => {
		const dom = view.dom.getBoundingClientRect();
		const { gaps, dom: origin, frame } = current(dom, frameBox(view));
		const gap = pickGap(
			gaps,
			x - dom.left + origin.left,
			y - dom.top + origin.top,
		);
		return gap && { gap, rect: relativeRect(gap.line, frame) };
	};
};
