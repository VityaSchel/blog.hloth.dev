import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { componentNames, specForNode } from "../mdx-doc/schema";

type AnchorKind = "line" | "top" | "middle";

const CONTAINERS = new Set([
	"blockquote",
	"footnotes",
	"footnoteDefinition",
	"list",
]);

const slotted = [...componentNames.keys()].filter(
	(name) => specForNode(name)?.content !== null,
);

const SLOTTED = new Set(["jsxBlock", ...slotted]);

const PASS_THROUGH = new Set([...CONTAINERS, "listItem", ...SLOTTED]);

export const isContainer = (node: PmNode) => CONTAINERS.has(node.type.name);

export const isListItem = (node: PmNode) => node.type.name === "listItem";

const WRAPPERS = new Set(["list", "blockquote"]);

export const isWrapper = (node: PmNode) => WRAPPERS.has(node.type.name);

export const isSlotted = (node: PmNode) => SLOTTED.has(node.type.name);

const leadsListItem = ($pos: ResolvedPos, depth: number) =>
	depth > 1 &&
	isListItem($pos.node(depth - 1)) &&
	$pos.index(depth - 1) === 0 &&
	!isContainer($pos.node(depth));

export const blockDepth = ($pos: ResolvedPos) => {
	let depth = 1;
	while (depth < $pos.depth && PASS_THROUGH.has($pos.node(depth).type.name))
		depth += 1;
	while (leadsListItem($pos, depth)) depth -= 1;
	return depth;
};

export const frameOf = ($block: ResolvedPos) => {
	if ($block.depth === 0) return $block.pos;
	const parent = $block.parent.type.name;
	return CONTAINERS.has(parent) || SLOTTED.has(parent)
		? $block.before()
		: $block.pos;
};

export const gutterFrameOf = ($block: ResolvedPos) => {
	const frame = frameOf($block);
	const owner = $block.doc.nodeAt(frame);
	return owner?.type.name === "footnoteDefinition"
		? frameOf($block.doc.resolve(frame))
		: frame;
};

export const anchorKind = (node: PmNode): AnchorKind => {
	if (isListItem(node) || isWrapper(node))
		return node.firstChild ? anchorKind(node.firstChild) : "line";
	if (node.type.name === "thematicBreak") return "middle";
	if (node.type.name === "codeBlock" || !node.isTextblock) return "top";
	return "line";
};
