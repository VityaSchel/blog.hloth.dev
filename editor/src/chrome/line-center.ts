import type { EditorView } from "prosemirror-view";
import { TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { anchorKind, isListItem, isWrapper } from "./block-scope";
import { firstTextLine, lineHeightOf, visualTop } from "./geometry";
import { firstLineBox } from "./line-box";
import { measuredLineCenter } from "./line-measure";

export const HANDLE_SIZE = 24;

const BAND = 2;

const middle = (box: DOMRect | null) => (box ? box.top + box.height / 2 : null);

const docLine = (view: EditorView, pos: number, node: PmNode) => {
	try {
		const at = TextSelection.near(view.state.doc.resolve(pos + 1), 1).from;
		if (at <= pos || at >= pos + node.nodeSize) return null;
		const coords = view.coordsAtPos(at, 1);
		if (coords.bottom <= 0 || coords.bottom <= coords.top) return null;
		return (coords.top + coords.bottom) / 2;
	} catch {
		return null;
	}
};

const textLine = (
	view: EditorView,
	pos: number,
	node: PmNode,
	element: Element,
) => {
	const measured = measuredLineCenter(view, node, element);
	if (measured !== null) return measured;
	const { top, center } = firstLineBox(element);
	if (center !== null) return center;
	const leading = lineHeightOf(element);
	const accepted = (candidate: number | null): candidate is number =>
		candidate !== null &&
		candidate >= top - 1 &&
		candidate <= top + leading * BAND;
	return (
		[docLine(view, pos, node), middle(firstTextLine(element))].find(accepted) ??
		top + leading / 2
	);
};

export const handleCenter = (
	view: EditorView,
	pos: number,
	node: PmNode,
): number => {
	const dom = view.nodeDOM(pos);
	if (!(dom instanceof Element)) return 0;
	if ((isListItem(node) || isWrapper(node)) && node.firstChild)
		return handleCenter(view, pos + 1, node.firstChild);
	const kind = anchorKind(node);
	if (kind === "top") return visualTop(dom) + HANDLE_SIZE / 2;
	if (kind === "middle") return middle(dom.getBoundingClientRect()) ?? 0;
	return textLine(view, pos, node, dom);
};
