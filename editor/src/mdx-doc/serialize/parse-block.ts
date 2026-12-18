import type { RootContent } from "mdast";
import type { Attrs, Node as PmNode } from "prosemirror-model";
import { parseMdx } from "../processor";
import { blocksFrom } from "../from-mdast";
import { schema } from "../schema";
import { definitionsIn } from "./defined";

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

export type Parsed = { node: PmNode; mdast: RootContent };

export const parserLike = (node: PmNode, document: string) => {
	const definitions = [
		...new Set([...definitionsFor(node), ...definitionsIn(document)]),
	];
	return (text: string): Parsed | null => {
		try {
			const source = [text, ...definitions].join("\n\n");
			const { children } = parseMdx(source);
			if (children.length !== definitions.length + 1) return null;
			const [mdast] = children;
			const [parsed] = blocksFrom([mdast], { source }, true);
			return parsed ? { node: parsed, mdast } : null;
		} catch {
			return null;
		}
	};
};
