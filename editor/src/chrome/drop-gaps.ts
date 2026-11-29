import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import type { Placement } from "./drop-rules";
import { GALLERY } from "../media/carousel";
import { contentColumn } from "./column";
import { contentBox, type Rect } from "./geometry";
import { boxOf } from "./slot-box";

type DropLine = Rect & { axis: "x" | "y"; at: number };

export type DropGap = {
	placement: Placement;
	line: DropLine;
	activate: number;
	box?: Rect;
};

const HALF = 1;
const NEST_OFFSET = 24;

const across = (left: number, right: number, y: number): DropLine => ({
	left,
	right,
	top: y - HALF,
	bottom: y + HALF,
	axis: "y",
	at: y,
});

const upright = (top: number, bottom: number, x: number): DropLine => ({
	left: x - HALF,
	right: x + HALF,
	top,
	bottom,
	axis: "x",
	at: x,
});

const inRow = (boxes: (DOMRect | null)[]) => {
	const [first, second] = boxes.filter(
		(box) => box !== null && box.width > 0 && box.height > 0,
	);
	return Boolean(
		first &&
		second &&
		second.left >= first.right - 1 &&
		second.top < first.bottom - 1,
	);
};

const contentElement = (view: EditorView, parent: number | null) => {
	if (parent === null) return view.dom;
	const outer = view.nodeDOM(parent);
	const { node } = view.domAtPos(parent + 1);
	const inner = node instanceof Element ? node : node.parentElement;
	if (inner && outer instanceof Element && outer.contains(inner)) return inner;
	return outer instanceof Element ? outer : null;
};

const textLeft = (view: EditorView, item: number) =>
	boxOf(view, item + 1)?.left ?? boxOf(view, item)?.left ?? 0;

const containerActivation = (
	view: EditorView,
	doc: PmNode,
	parent: number | null,
	content: Rect,
) => {
	if (parent === null) return content.left;
	if (doc.nodeAt(parent)?.type.name === "listItem")
		return textLeft(view, parent) + NEST_OFFSET;
	const $parent = doc.resolve(parent);
	if ($parent.depth === 0 || $parent.parent.type.name !== "listItem")
		return content.left;
	return textLeft(view, $parent.before()) + NEST_OFFSET;
};

const inColumn = (view: EditorView, content: Rect): Rect => {
	const { left, right } = contentColumn(view);
	return { ...content, left, right };
};

const around = (boxes: DOMRect[]): Rect => ({
	left: Math.min(...boxes.map((box) => box.left)),
	right: Math.max(...boxes.map((box) => box.right)),
	top: Math.min(...boxes.map((box) => box.top)),
	bottom: Math.max(...boxes.map((box) => box.bottom)),
});

type Container = {
	content: Rect;
	boxes: (DOMRect | null)[];
	row: boolean;
	grid: boolean;
	activate: number;
};

const measureContainer = (
	view: EditorView,
	doc: PmNode,
	parent: number | null,
): Container | null => {
	const container = parent === null ? doc : doc.nodeAt(parent);
	const element = contentElement(view, parent);
	if (!container || !element) return null;
	const content = contentBox(element);
	const boxes: (DOMRect | null)[] = [];
	const start = parent === null ? 0 : parent + 1;
	container.forEach((_child, offset) =>
		boxes.push(boxOf(view, start + offset)),
	);
	const activate = containerActivation(view, doc, parent, content);
	const placed = boxes.filter((box) => box !== null && box.height > 0);
	const grid = container.type.name === GALLERY && placed.length > 0;
	const block = grid ? around(placed as DOMRect[]) : content;
	const lines = parent === null ? inColumn(view, block) : block;
	return { content: lines, boxes, row: inRow(boxes), grid, activate };
};

const siblingGap = (
	{ content, boxes, row, grid, activate }: Container,
	index: number,
): Omit<DropGap, "placement"> => {
	const previous = index > 0 ? boxes[index - 1] : null;
	const next = index < boxes.length ? boxes[index] : null;
	const cell = next ?? previous;
	if (grid && cell) {
		const x = next ? next.left : cell.right;
		return { line: upright(cell.top, cell.bottom, x), activate, box: content };
	}
	if (row) {
		const left = previous ? previous.right : content.left;
		const right = next ? next.left : content.right;
		const line = upright(content.top, content.bottom, (left + right) / 2);
		return { line, activate, box: content };
	}
	const top = previous ? previous.bottom : content.top;
	const bottom = next ? next.top : content.bottom;
	const line = across(content.left, content.right, (top + bottom) / 2);
	return { line, activate };
};

const childGap = (
	view: EditorView,
	doc: PmNode,
	item: number,
): Omit<DropGap, "placement"> | null => {
	const node = doc.nodeAt(item);
	const first = boxOf(view, item + 1);
	const itemElement = view.nodeDOM(item);
	if (!node || !first || !(itemElement instanceof Element)) return null;
	const content = contentBox(itemElement);
	const nestedAt = item + 1 + node.child(0).nodeSize;
	const nested = node.childCount > 1 ? boxOf(view, nestedAt) : null;
	const activate = first.left + NEST_OFFSET;
	const next = nested ? null : boxOf(view, item + node.nodeSize);
	const below = nested?.top ?? next?.top ?? content.bottom;
	const y = (first.bottom + Math.max(first.bottom, below)) / 2;
	const inner = nested ? contentElement(view, nestedAt) : null;
	const left = inner ? contentBox(inner).left : activate;
	return { line: across(left, content.right, y), activate };
};

export const measureGaps = (view: EditorView, placements: Placement[]) => {
	const { doc } = view.state;
	const containers = new Map<number | null, Container | null>();
	const containerOf = (parent: number | null) => {
		if (!containers.has(parent))
			containers.set(parent, measureContainer(view, doc, parent));
		return containers.get(parent) ?? null;
	};
	const gaps: DropGap[] = [];
	for (const placement of placements) {
		const container =
			placement.kind === "sibling" ? containerOf(placement.parent) : null;
		const measured =
			placement.kind === "child"
				? childGap(view, doc, placement.item)
				: container && siblingGap(container, placement.index);
		if (measured) gaps.push({ placement, ...measured });
	}
	return gaps;
};
