import type { Node as PmNode } from "prosemirror-model";
import { isComponentNode } from "../schema";
import { nodeHash } from "../hash";
import { indentLines, lineIndent } from "./indent";
import { parserLike } from "./parse-block";

const WRAPPERS = new Set(["panorama", "carousel", "gallery"]);

const dedented = (text: string, indent: string) =>
	indent ? text.split(`\n${indent}`).join("\n") : text;

export const movedText = (node: PmNode, source: string): string | null => {
	const { sourceStart: start, sourceEnd: end } = node.attrs;
	if (!isComponentNode(node.type.name)) return null;
	if (typeof start !== "number" || typeof end !== "number") return null;
	const indent = lineIndent(source, start);
	if (!/^\t*$/.test(indent)) return null;
	const parsed = parserLike(
		node,
		source,
	)(source.slice(start - indent.length, end));
	return parsed && nodeHash(parsed.node) === nodeHash(node)
		? dedented(source.slice(start, end), indent)
		: null;
};

type Lookup = (node: PmNode) => string | null;

const wrappedText = (
	node: PmNode,
	source: string,
	lookup: Lookup,
): string | null => {
	if (!WRAPPERS.has(node.type.name) || node.attrs.attributes.length)
		return null;
	const items: string[] = [];
	node.forEach((child) =>
		items.push(lookup(child) ?? movedText(child, source) ?? ""),
	);
	if (items.some((item) => !item)) return null;
	const name = String(node.attrs.name);
	return `<${name}>\n${indentLines(items.join("\n"), "\t")}\n</${name}>`;
};

const nested = (node: PmNode, source: string) =>
	typeof node.attrs.sourceStart === "number" &&
	lineIndent(source, node.attrs.sourceStart) !== "";

export const keptLayout = (
	node: PmNode,
	source: string,
	lookup: Lookup = () => null,
): string | null =>
	wrappedText(node, source, lookup) ??
	lookup(node) ??
	(nested(node, source) ? movedText(node, source) : null);
