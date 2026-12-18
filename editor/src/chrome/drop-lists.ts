import { Fragment, type Node as PmNode } from "prosemirror-model";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import type { Transaction } from "prosemirror-state";
import { isTightList } from "../plugins/tight-lists";

const { blockquote, codeBlock, list, listItem } = schema.nodes;

const tighten = (items: Fragment) => {
	const tight: PmNode[] = [];
	items.forEach((item) =>
		tight.push(
			item.type.create({ ...item.attrs, spread: false }, item.content),
		),
	);
	return Fragment.from(tight);
};

export const asItems = (node: PmNode) =>
	node.type === listItem
		? Fragment.from(node)
		: node.type === list
			? node.content
			: Fragment.from(listItem.create({ spread: false }, node));

export const tightItems = (target: PmNode, items: Fragment) =>
	isTightList(target) ? tighten(items) : items;

export const listWith = (ordered: boolean, node: PmNode) =>
	list.create(
		{ ordered, start: ordered ? 1 : null, spread: false },
		tighten(asItems(node)),
	);

const emptyComponent = (node: PmNode) =>
	isComponentBlock(node) &&
	(node.childCount === 0 ||
		(node.childCount === 1 &&
			node.firstChild!.isTextblock &&
			node.firstChild!.content.size === 0));

const blankInside = (node: PmNode): boolean => {
	if (!isComponentBlock(node)) return false;
	if (node.childCount > 1) return true;
	return node.firstChild ? blankInside(node.firstChild) : false;
};

const flush = (left: PmNode, right: PmNode) => {
	if (right.type === codeBlock || right.type === list) return true;
	if (right.type === blockquote) return left.type !== blockquote;
	if (emptyComponent(right)) return true;
	return left.type === codeBlock || emptyComponent(left);
};

export const needsSpread = (item: PmNode) => {
	let needed = false;
	item.forEach((child, _offset, index) => {
		if (blankInside(child)) needed = true;
		if (index > 0 && !flush(item.child(index - 1), child)) needed = true;
	});
	return needed;
};

export const itemAround = (doc: PmNode, pos: number) => {
	const $pos = doc.resolve(Math.min(pos, doc.content.size));
	return $pos.depth > 0 && $pos.parent.type === listItem ? $pos.before() : null;
};

export const settleSpread = (tr: Transaction, item: number) => {
	const node = tr.doc.nodeAt(item);
	if (node?.type !== listItem) return;
	const spread =
		needsSpread(node) || (node.childCount > 1 && Boolean(node.attrs.spread));
	if (spread !== node.attrs.spread)
		tr.setNodeMarkup(item, undefined, { ...node.attrs, spread });
};
