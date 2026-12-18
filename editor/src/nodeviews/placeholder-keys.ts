import { NodeSelection, TextSelection } from "prosemirror-state";
import type { ResolvedPos, Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { GapCursor } from "prosemirror-gapcursor";
import { isComponentNode } from "../mdx-doc/schema";

type NeedsData = (node: PmNode) => boolean;

const ARROWS: Record<
	string,
	{ dir: -1 | 1; edge: "up" | "down" | "left" | "right" }
> = {
	ArrowDown: { dir: 1, edge: "down" },
	ArrowRight: { dir: 1, edge: "right" },
	ArrowUp: { dir: -1, edge: "up" },
	ArrowLeft: { dir: -1, edge: "left" },
};

export const plain = (event: KeyboardEvent) =>
	!event.isComposing &&
	!event.shiftKey &&
	!event.altKey &&
	!event.metaKey &&
	!event.ctrlKey;

const neighbour = ($from: ResolvedPos, dir: -1 | 1) => {
	const doc = $from.doc;
	let $pos = doc.resolve(dir > 0 ? $from.after() : $from.before());
	while ($pos.depth > 0 && !(dir > 0 ? $pos.nodeAfter : $pos.nodeBefore))
		$pos = doc.resolve(dir > 0 ? $pos.after() : $pos.before());
	const node = dir > 0 ? $pos.nodeAfter : $pos.nodeBefore;
	if (!node) return null;
	return { node, pos: dir > 0 ? $pos.pos : $pos.pos - node.nodeSize };
};

const blankWithin = (
	node: PmNode,
	pos: number,
	dir: -1 | 1,
	needsData: NeedsData,
): number | null => {
	if (!isComponentNode(node.type.name)) return null;
	if (needsData(node)) return pos;
	const child = dir > 0 ? node.firstChild : node.lastChild;
	if (!child) return null;
	const childPos = dir > 0 ? pos + 1 : pos + node.nodeSize - 1 - child.nodeSize;
	return blankWithin(child, childPos, dir, needsData);
};

export const blankBeside = (
	view: EditorView,
	event: KeyboardEvent,
	needsData: NeedsData,
) => {
	const arrow = ARROWS[event.key];
	const { selection } = view.state;
	if (!arrow || !plain(event)) return null;
	if (!(selection instanceof TextSelection) || !selection.empty) return null;
	const { $from } = selection;
	if (!$from.parent.isTextblock || $from.depth === 0) return null;
	if (!view.endOfTextblock(arrow.edge)) return null;
	const next = neighbour($from, arrow.dir);
	const pos = next && blankWithin(next.node, next.pos, arrow.dir, needsData);
	if (pos === null || pos === undefined) return null;
	const node = view.state.doc.nodeAt(pos);
	return node && NodeSelection.isSelectable(node) ? pos : null;
};

export const blankAround = (view: EditorView, needsData: NeedsData) => {
	const { selection } = view.state;
	const { $from } = selection;
	const inEmptySlot =
		selection instanceof TextSelection &&
		selection.empty &&
		$from.parent.isTextblock &&
		$from.parent.content.size === 0 &&
		$from.depth > 1 &&
		needsData($from.node(-1));
	if (inEmptySlot) return $from.before(-1);
	if (!(selection instanceof GapCursor)) return null;
	for (let depth = $from.depth; depth > 0; depth -= 1)
		if (needsData($from.node(depth))) return $from.before(depth);
	return null;
};
