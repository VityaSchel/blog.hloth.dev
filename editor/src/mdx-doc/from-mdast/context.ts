import type { Node as MdastNode } from "mdast";

export type Context = { source: string };

export const sourceAttrs = (node: MdastNode) => ({
	sourceStart: node.position?.start.offset ?? null,
	sourceEnd: node.position?.end.offset ?? null,
});

export const rawSource = (context: Context, node: MdastNode): string => {
	const { start, end } = node.position ?? {};
	if (start?.offset === undefined || end?.offset === undefined) return "";
	return context.source.slice(start.offset, end.offset);
};
