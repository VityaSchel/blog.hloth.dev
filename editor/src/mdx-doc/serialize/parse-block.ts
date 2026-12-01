import type { Attrs, Node as PmNode } from "prosemirror-model";
import { parseMdx } from "../processor";
import { blocksFrom } from "../from-mdast";
import { schema } from "../schema";

const labelOf = ({ label, identifier }: Attrs) => String(label ?? identifier);

const definitionsFor = (node: PmNode) => {
	const lines = new Set<string>();
	node.descendants((child) => {
		if (child.type === schema.nodes.footnoteReference)
			lines.add(`[^${labelOf(child.attrs)}]: x`);
		const reference = schema.marks.linkReference.isInSet(child.marks);
		if (reference) lines.add(`[${labelOf(reference.attrs)}]: x`);
	});
	return [...lines];
};

export const parserLike = (node: PmNode) => {
	const definitions = definitionsFor(node);
	return (text: string): PmNode | null => {
		try {
			const source = [text, ...definitions].join("\n\n");
			const { children } = parseMdx(source);
			if (children.length !== definitions.length + 1) return null;
			const [block] = children;
			return blocksFrom([block], { source }, true)[0] ?? null;
		} catch {
			return null;
		}
	};
};
