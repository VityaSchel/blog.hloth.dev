import type { Node as PmNode } from "prosemirror-model";
import type { Mappable } from "./surfaces";

const GONE = { deleted: true };

const occurrences = (doc: PmNode, node: PmNode) => {
	const found: number[] = [];
	doc.descendants((child, pos) => {
		if (child === node) found.push(pos);
		return found.length < 2 && !child.isTextblock;
	});
	return found;
};

const locate = (after: PmNode, node: PmNode, pos: number) => {
	if (pos <= after.content.size && after.nodeAt(pos) === node) return pos;
	const found = occurrences(after, node);
	return found.length === 1 ? found[0] : null;
};

export const nodeMapping = (before: PmNode, after: PmNode): Mappable => ({
	mapResult: (pos, assoc = 1) => {
		if (pos < 0 || pos > before.content.size) return { pos, ...GONE };
		const node =
			assoc < 0 ? before.resolve(pos).nodeBefore : before.nodeAt(pos);
		const start = assoc < 0 && node ? pos - node.nodeSize : pos;
		const next = node ? locate(after, node, start) : null;
		if (!node || next === null) return { pos, ...GONE };
		return {
			pos: assoc < 0 ? next + node.nodeSize : next,
			deleted: false,
		};
	},
});
