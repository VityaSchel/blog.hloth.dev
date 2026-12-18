import type { EditorState } from "prosemirror-state";
import type { Node as PmNode, NodeType, ResolvedPos } from "prosemirror-model";
import { naturalOrder } from "../media/client";
import { componentNodeName, schema } from "../mdx-doc/schema";
import type { Placement, UploadAs } from "./insertables";

export type InsertOrigin = {
	pos: number;
	above?: boolean;
	slash?: { from: number; to: number };
	caret?: number;
};

export type InsertPosition = { from: number; to: number };

export type UploadPlan<T> = { as: UploadAs; files: T[] };

export const planInsert = <T extends { name: string }>(
	files: Iterable<T>,
	kind: UploadAs,
): UploadPlan<T> | null => {
	const sorted = naturalOrder(files);
	if (!sorted.length) return null;
	if (kind === "image")
		return { as: sorted.length > 1 ? "carousel" : "image", files: sorted };
	if (kind === "carousel" || kind === "gallery")
		return { as: kind, files: sorted };
	return { as: kind, files: sorted.slice(0, 1) };
};

export const NESTABLE = new Set([
	"list",
	"listItem",
	"blockquote",
	componentNodeName("Callout"),
]);

const originNode = (state: EditorState, pos: number) => {
	const node = state.doc.nodeAt(pos);
	if (node?.type === schema.nodes.listItem && node.firstChild)
		return { $at: state.doc.resolve(pos + 1), node: node.firstChild };
	return node ? { $at: state.doc.resolve(pos), node } : null;
};

const nestDepth = ($before: ResolvedPos) => {
	for (let depth = 1; depth <= $before.depth; depth += 1)
		if (!NESTABLE.has($before.node(depth).type.name)) return depth;
	return $before.depth + 1;
};

const accepts = ($before: ResolvedPos, depth: number, type: NodeType) => {
	const index = $before.index(depth - 1);
	return $before.node(depth - 1).canReplaceWith(index + 1, index + 1, type);
};

const emptyOrigin = (node: PmNode, slash?: InsertOrigin["slash"]) => {
	if (node.type !== schema.nodes.paragraph) return false;
	const typed = slash ? slash.to - slash.from : 0;
	return node.content.size === typed && node.textContent.length === typed;
};

const replaceable = ($before: ResolvedPos, type: NodeType) =>
	$before.parent.childCount > 1 &&
	$before.parent.canReplaceWith($before.index(), $before.index() + 1, type);

export const planInsertPosition = (
	state: EditorState,
	origin: InsertOrigin,
	type: NodeType,
	placement: Placement,
): InsertPosition | null => {
	const found = originNode(state, origin.pos);
	if (!found) return null;
	const { $at: $before, node } = found;
	const own = $before.depth + 1;
	let depth = placement === "top" ? 1 : nestDepth($before);
	while (depth > 1 && !accepts($before, depth, type)) depth -= 1;
	const from = depth === own ? $before.pos : $before.before(depth);
	const to = depth === own ? $before.pos + node.nodeSize : $before.after(depth);
	if (
		depth === own &&
		emptyOrigin(node, origin.slash) &&
		replaceable($before, type)
	)
		return { from, to };
	const at = origin.above ? from : to;
	return { from: at, to: at };
};
