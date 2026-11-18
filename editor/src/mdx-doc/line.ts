import type { RootContent } from "mdast";
import type { MdxJsxTextElement } from "mdast-util-mdx-jsx";
import type { Node as PmNode } from "prosemirror-model";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";

export type LineBlock = Extract<RootContent, { type: "paragraph" | "heading" }>;

export const lineElement = (node: RootContent): MdxJsxTextElement | null => {
	if (node.type !== "paragraph" && node.type !== "heading") return null;
	const [only] = node.children;
	return node.children.length === 1 &&
		only.type === "mdxJsxTextElement" &&
		only.name &&
		componentSpec(only.name)?.content
		? only
		: null;
};

export const lineDepth = (node: LineBlock): number =>
	node.type === "heading" ? node.depth : 0;

const hasBreak = (node: PmNode) => {
	let found = false;
	node.descendants((child) => {
		if (child.type.name === "hardBreak") found = true;
		return !found;
	});
	return found;
};

export const fitsOneLine = (node: PmNode): boolean => {
	if (typeof node.attrs.oneLine !== "number") return false;
	if (node.childCount === 0) return true;
	const only = node.firstChild!;
	return (
		node.childCount === 1 && only.type.name === "paragraph" && !hasBreak(only)
	);
};
