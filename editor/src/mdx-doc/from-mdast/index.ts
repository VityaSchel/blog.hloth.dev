import type { Root } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../schema";
import { smartTree } from "../glyphs";
import { blocksFrom as rawBlocksFrom } from "./blocks";
import { withFootnotes } from "./footnotes";

export const docFromMdast = (tree: Root, source: string): PmNode =>
	smartTree(
		schema.nodes.doc.create(
			null,
			withFootnotes(rawBlocksFrom(tree.children, { source }, true)),
		),
	);

export const blocksFrom = (
	...args: Parameters<typeof rawBlocksFrom>
): PmNode[] => rawBlocksFrom(...args).map(smartTree);

export { BLOCK_TYPES, HIDDEN_TYPES } from "./blocks";
export { inlineFrom } from "./inline";
