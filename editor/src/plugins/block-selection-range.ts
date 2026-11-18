import { Fragment, type Node as PmNode } from "prosemirror-model";

export type BlockRange = { from: number; to: number };

const SEALED = new Set([
	"table",
	"tableHead",
	"tableBody",
	"tableRow",
	"tableCell",
	"footnotes",
	"footnoteDefinition",
]);

export const holdsBlocks = (node: PmNode) => {
	if (node.isTextblock || node.isAtom || SEALED.has(node.type.name))
		return false;
	const match = node.type.contentMatch;
	const sample = node.firstChild?.type ?? match.defaultType;
	return Boolean(sample && match.matchType(sample)?.matchType(sample));
};

const isFootnotes = (node: PmNode) => node.type.name === "footnotes";

export const emptiedBy = (node: PmNode, first: number, last: number) =>
	first === 0 &&
	last === node.childCount - 1 &&
	!node.type.validContent(Fragment.empty);

export const rangeBetween = (
	doc: PmNode,
	a: number,
	b: number,
): BlockRange | null => {
	const $a = doc.resolve(Math.min(a, b));
	const $b = doc.resolve(Math.max(a, b));
	let depth = $a.sharedDepth($b.pos);
	while (depth > 0 && !holdsBlocks($a.node(depth))) depth -= 1;
	const parent = $a.node(depth);
	let first = $a.index(depth);
	if (first >= parent.childCount) return null;
	let last = $b.depth === depth ? $b.index(depth) - 1 : $b.index(depth);
	last = Math.min(Math.max(first, last), parent.childCount - 1);
	while (last >= first && isFootnotes(parent.child(last))) last -= 1;
	if (last < first) return null;
	while (depth > 0 && $a.node(depth).type.name === "listItem" && first === 0) {
		depth -= 1;
		first = last = $a.index(depth);
	}
	return {
		from: $a.posAtIndex(first, depth),
		to: $a.posAtIndex(last + 1, depth),
	};
};

export const rangeAt = (doc: PmNode, pos: number) =>
	rangeBetween(doc, pos, pos);

export const allBlocks = (doc: PmNode): BlockRange | null => {
	let end = 0;
	doc.forEach((child, offset) => {
		if (!isFootnotes(child)) end = offset + child.nodeSize;
	});
	return end > 0 ? { from: 0, to: end } : null;
};

export const blocksIn = (doc: PmNode, { from, to }: BlockRange) => {
	const blocks: { pos: number; node: PmNode }[] = [];
	for (let pos = from; pos < to; ) {
		const node = doc.nodeAt(pos);
		if (!node) break;
		blocks.push({ pos, node });
		pos += node.nodeSize;
	}
	return blocks;
};

export const sameRange = (a: BlockRange | null, b: BlockRange | null) =>
	a?.from === b?.from && a?.to === b?.to;

export const removalSpan = (doc: PmNode, range: BlockRange): BlockRange => {
	let span = range;
	for (;;) {
		const $from = doc.resolve(span.from);
		const first = $from.index();
		const last = doc.resolve(span.to).index() - 1;
		if ($from.depth === 0 || !emptiedBy($from.parent, first, last)) return span;
		span = { from: $from.before(), to: $from.after() };
	}
};
