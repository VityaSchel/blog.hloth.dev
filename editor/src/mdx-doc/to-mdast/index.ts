import type { Root } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { blockFrom } from "./blocks";
import { childrenOf } from "./inline";
import { isDefinition } from "../from-mdast/footnotes";

const startOf = (node: PmNode) => node.attrs.sourceStart as number | null;

const inSourceOrder = (nodes: PmNode[]): PmNode[] => {
	const pending = nodes
		.filter(isDefinition)
		.sort((a, b) => (startOf(a) ?? Infinity) - (startOf(b) ?? Infinity));
	const ordered: PmNode[] = [];
	for (const node of nodes.filter((child) => !isDefinition(child))) {
		const start = startOf(node);
		while (
			start !== null &&
			pending.length &&
			(startOf(pending[0]) ?? Infinity) < start
		)
			ordered.push(pending.shift()!);
		ordered.push(node);
	}
	return [...ordered, ...pending];
};

export const mdastFromDoc = (doc: PmNode): Root => ({
	type: "root",
	children: inSourceOrder(childrenOf(doc)).map(blockFrom),
});

export { blockFrom } from "./blocks";
export {
	phrasingFrom,
	childrenOf,
	contentBlocks,
	hasBlankCaption,
} from "./inline";
