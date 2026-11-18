import { Fragment, type Node as PmNode } from "prosemirror-model";
import { serializeBlock } from "../mdx-doc/serialize";
import { parseMdx } from "../mdx-doc/processor";
import { blocksFrom } from "../mdx-doc/from-mdast";

export const blocksMdx = (nodes: PmNode[]) =>
	nodes.map((node) => serializeBlock(node)).join("\n\n");

export const mdxBlocks = (source: string): Fragment | null => {
	try {
		const blocks = blocksFrom(parseMdx(source).children, { source });
		return blocks.length ? Fragment.from(blocks) : null;
	} catch {
		return null;
	}
};
