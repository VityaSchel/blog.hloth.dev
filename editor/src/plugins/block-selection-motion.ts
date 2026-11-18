import type { Node as PmNode } from "prosemirror-model";
import type { Selection } from "prosemirror-state";
import { BlockSelection } from "./block-selection";
import { rangeBetween, type BlockRange } from "./block-selection-range";

type Indexes = { anchor: number; head: number };

const indexesOf = (selection: BlockSelection): Indexes => {
	const first = selection.$from.index();
	const last = selection.$to.index() - 1;
	return selection.headFirst
		? { anchor: last, head: first }
		: { anchor: first, head: last };
};

const usable = (parent: PmNode, index: number) =>
	index >= 0 &&
	index < parent.childCount &&
	parent.child(index).type.name !== "footnotes";

const normalized = (
	doc: PmNode,
	range: BlockRange,
	headFirst: boolean,
): Selection | null => {
	const fitted = rangeBetween(doc, range.from, range.to);
	return fitted ? BlockSelection.create(doc, fitted, headFirst) : null;
};

const withIndexes = (selection: BlockSelection, { anchor, head }: Indexes) => {
	const { $from } = selection;
	const doc = $from.doc;
	const from = $from.posAtIndex(Math.min(anchor, head));
	const to = $from.posAtIndex(Math.max(anchor, head) + 1);
	return normalized(doc, { from, to }, head < anchor);
};

const parentBlock = (selection: BlockSelection): Selection | null => {
	const { $from } = selection;
	if ($from.depth === 0) return null;
	const pos = $from.before();
	return normalized(
		$from.doc,
		{ from: pos, to: pos + $from.parent.nodeSize },
		false,
	);
};

export const extendSelection = (
	selection: BlockSelection,
	direction: -1 | 1,
): Selection | null => {
	const indexes = indexesOf(selection);
	const head = indexes.head + direction;
	if (!usable(selection.$from.parent, head)) return parentBlock(selection);
	return withIndexes(selection, { anchor: indexes.anchor, head });
};

export const stepSelection = (
	selection: BlockSelection,
	direction: -1 | 1,
): Selection | null => {
	const { anchor, head } = indexesOf(selection);
	const edge = direction < 0 ? Math.min(anchor, head) : Math.max(anchor, head);
	const target = edge + direction;
	if (usable(selection.$from.parent, target))
		return withIndexes(selection, { anchor: target, head: target });
	return (
		parentBlock(selection) ??
		withIndexes(selection, { anchor: edge, head: edge })
	);
};

export const extendTo = (
	selection: Selection,
	anchor: BlockRange,
	target: BlockRange,
): Selection | null => {
	const doc = selection.$from.doc;
	const from = Math.min(anchor.from, target.from);
	const to = Math.max(anchor.to, target.to);
	const range = rangeBetween(doc, from, to);
	return range
		? BlockSelection.create(doc, range, target.from < anchor.from)
		: null;
};

export const anchorRange = (selection: Selection): BlockRange | null => {
	if (!(selection instanceof BlockSelection))
		return rangeBetween(selection.$from.doc, selection.from, selection.from);
	const { anchor } = indexesOf(selection);
	const from = selection.$from.posAtIndex(anchor);
	const node = selection.$from.parent.child(anchor);
	return { from, to: from + node.nodeSize };
};
