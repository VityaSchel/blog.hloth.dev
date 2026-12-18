import { Fragment, type Node as PmNode } from "prosemirror-model";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import { blankTailStart } from "../mdx-doc/normalize";
import { asItems, listWith, tightItems } from "./drop-lists";
import { isWrapper } from "./block-scope";

export type Placement =
	| { kind: "sibling"; parent: number | null; index: number }
	| { kind: "child"; item: number };

export type Plan = {
	at: number;
	content: Fragment;
	split: PmNode | null;
	noop: boolean;
	converted: boolean;
};

const SEALED = new Set([
	"codeBlock",
	"table",
	"tableHead",
	"tableBody",
	"tableRow",
	"footnotes",
	"footnoteDefinition",
	"jsxBlock",
]);
const UNDRAGGABLE = new Set(["footnotes", "footnoteDefinition"]);
const CHILDREN = new Set(["paragraph", "list", "listItem"]);
const ITEM_BLOCKS = new Set(["codeBlock", "blockquote"]);

export const { list, listItem, paragraph } = schema.nodes;

const joinsItems = (node: PmNode) =>
	ITEM_BLOCKS.has(node.type.name) || isComponentBlock(node);

const holdsDrops = (node: PmNode) =>
	!node.isTextblock && !node.isAtom && !SEALED.has(node.type.name);

const nodeOf = (doc: PmNode, pos: number | null) =>
	pos === null ? doc : doc.nodeAt(pos);

const startOf = (pos: number | null) => (pos === null ? 0 : pos + 1);

export const removalRange = (doc: PmNode, pos: number) => {
	const node = doc.nodeAt(pos);
	if (!node) return null;
	let $pos = doc.resolve(pos);
	let range = { from: pos, to: pos + node.nodeSize };
	for (;;) {
		const index = $pos.index();
		if ($pos.parent.canReplace(index, index + 1)) return range;
		const { parent } = $pos;
		if ($pos.depth === 0 || !isWrapper(parent)) return null;
		if (parent.childCount !== 1) return null;
		range = { from: $pos.before(), to: $pos.after() };
		$pos = doc.resolve(range.from);
	}
};

const siblingPlan = (
	doc: PmNode,
	node: PmNode,
	sourceList: PmNode | null,
	parent: number | null,
	index: number,
): Plan | null => {
	const container = nodeOf(doc, parent);
	if (!container || !holdsDrops(container)) return null;
	const at = doc.resolve(startOf(parent)).posAtIndex(index);
	if (parent === null && at > blankTailStart(doc)) return null;
	const plan = { at, split: null, noop: false, converted: false };
	if (container.type === listItem) {
		if (index === 0 || !joinsItems(node)) return null;
		if (!container.canReplaceWith(index, index, node.type)) return null;
		return { ...plan, content: Fragment.from(node) };
	}
	if (container.type === list) {
		if (node.type === listItem || node.type === list)
			return { ...plan, content: tightItems(container, asItems(node)) };
		const $list = doc.resolve(parent!);
		if ($list.parent.type === listItem) return null;
		if (index === 0 || index === container.childCount) return null;
		if (!$list.parent.canReplaceWith($list.index(), $list.index(), node.type))
			return null;
		return { ...plan, content: Fragment.from(node), split: container };
	}
	if (node.type === listItem) {
		const wrapped = listWith(Boolean(sourceList?.attrs.ordered), node);
		if (!container.canReplaceWith(index, index, list)) return null;
		return { ...plan, content: Fragment.from(wrapped), converted: true };
	}
	if (!container.canReplaceWith(index, index, node.type)) return null;
	return { ...plan, content: Fragment.from(node) };
};

const childPlan = (
	doc: PmNode,
	node: PmNode,
	source: number,
	item: number,
): Plan | null => {
	const target = doc.nodeAt(item);
	if (!target?.firstChild || target.type !== listItem) return null;
	if (!CHILDREN.has(node.type.name)) return null;
	const nested = target.childCount > 1 ? target.child(1) : null;
	const after = item + 1 + target.child(0).nodeSize;
	const plan = { split: null, converted: node.type === paragraph };
	if (nested?.type !== list) {
		const ordered = Boolean(doc.resolve(item).parent.attrs.ordered);
		const content = Fragment.from(listWith(ordered, node));
		return { ...plan, at: after, content, noop: false };
	}
	const content = tightItems(nested, asItems(node));
	const noop = source === after || source === after + 1;
	return { ...plan, at: after + 1, content, noop };
};

const isSourceGap = (doc: PmNode, source: number, placement: Placement) => {
	if (placement.kind !== "sibling") return false;
	const $source = doc.resolve(source);
	const parent = $source.depth === 0 ? null : $source.before();
	const index = $source.index();
	return (
		parent === placement.parent &&
		(placement.index === index || placement.index === index + 1)
	);
};

const movable = (doc: PmNode, source: number) => {
	const node = doc.nodeAt(source);
	if (!node || UNDRAGGABLE.has(node.type.name)) return null;
	return removalRange(doc, source) ? node : null;
};

export const planDrop = (
	doc: PmNode,
	source: number,
	placement: Placement,
	node = movable(doc, source),
): Plan | null => {
	if (!node) return null;
	const host = placement.kind === "sibling" ? placement.parent : placement.item;
	if (host !== null && host >= source && host < source + node.nodeSize)
		return null;
	const $source = doc.resolve(source);
	const sourceList = $source.parent.type === list ? $source.parent : null;
	const plan =
		placement.kind === "sibling"
			? siblingPlan(doc, node, sourceList, placement.parent, placement.index)
			: childPlan(doc, node, source, placement.item);
	if (!plan) return null;
	return { ...plan, noop: plan.noop || isSourceGap(doc, source, placement) };
};

export const dropPlacements = (doc: PmNode, source: number): Placement[] => {
	const node = movable(doc, source);
	if (!node) return [];
	const found: Placement[] = [];
	const offer = (placement: Placement) => {
		if (planDrop(doc, source, placement, node)) found.push(placement);
	};
	const visit = (container: PmNode, parent: number | null) => {
		if (holdsDrops(container))
			for (let index = 0; index <= container.childCount; index += 1)
				offer({ kind: "sibling", parent, index });
	};
	visit(doc, null);
	doc.descendants((child, pos) => {
		if (pos === source || SEALED.has(child.type.name)) return false;
		if (child.type === listItem) offer({ kind: "child", item: pos });
		visit(child, pos);
		return !child.isTextblock;
	});
	return found;
};

export type DropMode = "insert" | "split" | "wrap" | "nest" | "items";

export const dropMode = (
	doc: PmNode,
	source: number,
	placement: Placement,
): DropMode | null => {
	const plan = planDrop(doc, source, placement);
	if (!plan) return null;
	if (placement.kind === "child") return "nest";
	if (plan.split) return "split";
	if (
		plan.content.childCount === 1 &&
		plan.content.firstChild === doc.nodeAt(source)
	)
		return "insert";
	return plan.converted ? "wrap" : "items";
};
