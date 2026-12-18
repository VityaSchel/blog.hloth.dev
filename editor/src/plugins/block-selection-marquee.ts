import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { BlockSelection } from "./block-selection";
import { gutterLayout, siteMarginAt } from "../chrome/gutter-layout";
import { marqueeStart } from "../chrome/marquee-zone";
import {
	holdsBlocks,
	rangeBetween,
	type BlockRange,
} from "./block-selection-range";

export type Band = { top: number; bottom: number };

type Hit = { pos: number; node: PmNode; top: number; bottom: number };

export const boxOf = (dom: Node | null) => {
	if (!(dom instanceof Element)) return null;
	const range = dom.ownerDocument.createRange();
	range.selectNode(dom);
	const box = range.getBoundingClientRect();
	return box.width || box.height ? box : dom.getBoundingClientRect();
};

const hitsIn = (
	view: EditorView,
	parent: PmNode,
	start: number,
	band: Band,
) => {
	const hits: Hit[] = [];
	parent.forEach((node, offset) => {
		if (node.type.name === "footnotes") return;
		const box = boxOf(view.nodeDOM(start + offset));
		if (box && box.bottom > band.top && box.top < band.bottom)
			hits.push({
				pos: start + offset,
				node,
				top: box.top,
				bottom: box.bottom,
			});
	});
	return hits;
};

const spanOf = (doc: PmNode, hits: Hit[]) => {
	const last = hits[hits.length - 1];
	return rangeBetween(doc, hits[0].pos, last.pos + last.node.nodeSize);
};

const covers = (band: Band, hit: Hit) =>
	band.top <= hit.top && band.bottom >= hit.bottom;

export const bandRange = (view: EditorView, band: Band): BlockRange | null => {
	const { doc } = view.state;
	let parent = doc;
	let start = 0;
	let held: Hit[] = [];
	for (;;) {
		const hits = hitsIn(view, parent, start, band);
		if (!hits.length) return held.length ? spanOf(doc, held) : null;
		const [only] = hits;
		if (hits.length > 1 || !holdsBlocks(only.node) || covers(band, only))
			return spanOf(doc, hits);
		held = hits;
		parent = only.node;
		start = only.pos + 1;
	}
};

export const bandSelection = (
	view: EditorView,
	band: Band,
	headFirst: boolean,
) => {
	const range = bandRange(view, band);
	return range ? BlockSelection.create(view.state.doc, range, headFirst) : null;
};

const STARTS_IN = ".postkit-component";
const HANDLE = "[data-postkit-handle]";

const gripLineY = (root: Document) => {
	const box = root.querySelector(HANDLE)?.getBoundingClientRect();
	return box && box.height > 0 ? box.top + box.height / 2 : null;
};

export const marqueeZone = (view: EditorView, event: MouseEvent) => {
	const root = view.dom.ownerDocument;
	const frameWidth = root.documentElement.clientWidth;
	const layout = gutterLayout({
		frameWidth,
		siteMargin: siteMarginAt(frameWidth),
	});
	return marqueeStart({ x: event.clientX, y: event.clientY }, layout, {
		gripLineY: gripLineY(root),
		betweenBlocks: event.target === view.dom,
	});
};

export const startsMarquee = (view: EditorView, event: MouseEvent) => {
	const { target } = event;
	if (event.button !== 0 || event.shiftKey || event.metaKey) return false;
	if (event.ctrlKey || event.altKey || !(target instanceof Element))
		return false;
	if (target !== view.dom && !target.contains(view.dom)) return false;
	const onComponent = view.dom.ownerDocument
		.elementsFromPoint(event.clientX, event.clientY)
		.some(
			(element) => view.dom.contains(element) && element.closest(STARTS_IN),
		);
	return !onComponent && marqueeZone(view, event);
};
