import type { Heading, Paragraph, RootContent } from "mdast";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { blocksFrom, HIDDEN_TYPES } from "../from-mdast";
import { nodeHash } from "../hash";
import { span } from "./edits";
import { lineIndent } from "./indent";
import type { Markers } from "./markers";
import { parserLike } from "./parse-block";
import { spliceText } from "./text-splice";

const CONTAINERS = new Set(["list", "blockquote", "footnoteDefinition"]);

type Leaf = { node: PmNode; mdast: Paragraph | Heading };

const sameShell = (a: PmNode, b: PmNode) =>
	a.childCount === b.childCount &&
	nodeHash(a.copy(Fragment.empty)) === nodeHash(b.copy(Fragment.empty));

const changedLeaf = (
	node: PmNode,
	original: PmNode,
	mdast: RootContent,
): Leaf | null => {
	if (mdast.type === "paragraph" || mdast.type === "heading")
		return node.type === original.type ? { node, mdast } : null;
	const children =
		"children" in mdast
			? (mdast.children as RootContent[]).filter(
					(child) => !HIDDEN_TYPES.has(child.type),
				)
			: [];
	if (children.length !== node.childCount) return null;
	if (!sameShell(node, original)) return null;
	const changed = node.children.flatMap((child, index) =>
		nodeHash(child) === nodeHash(original.child(index)) ? [] : [index],
	);
	const [index] = changed;
	return index === undefined || changed.length > 1
		? null
		: changedLeaf(node.child(index), original.child(index), children[index]!);
};

export const spliceNestedText = (
	node: PmNode,
	mdast: RootContent,
	source: string,
	markers: Markers,
): string | null => {
	if (!CONTAINERS.has(mdast.type)) return null;
	const [original] = blocksFrom([mdast], { source }, true);
	const leaf = original && changedLeaf(node, original, mdast);
	if (!leaf) return null;
	const { start, end } = span(mdast);
	const { start: from, end: to } = span(leaf.mdast);
	if (start < 0 || from < 0) return null;
	const indent = /^[\t ]*$/.exec(lineIndent(source, start))?.[0] ?? "";
	const before = source.slice(start, from);
	const after = source.slice(to, end);
	const around = (slice: string) =>
		`${slice ? before : before.replace(/\r?\n[\t >]*$/, "")}${slice}${after}`;
	const parse = parserLike(node, source);
	const text = spliceText(
		{ node, mdast, reparse: (slice) => parse(indent + around(slice)) },
		leaf.node,
		leaf.mdast.children,
		source,
		{ from, to },
		markers,
	);
	return text === null ? null : around(text);
};
