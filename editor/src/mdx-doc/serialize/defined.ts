import type { Nodes, Root } from "mdast";
import { parseMdx } from "../processor";

let known: { source: string; lines: string[] } | null = null;

const linesIn = (tree: Root) => {
	const lines = new Set<string>();
	const walk = (node: Nodes) => {
		if (node.type === "definition")
			lines.add(`[${node.label ?? node.identifier}]: x`);
		if (node.type === "footnoteDefinition")
			lines.add(`[^${node.label ?? node.identifier}]: x`);
		if ("children" in node) for (const child of node.children) walk(child);
	};
	walk(tree);
	return [...lines];
};

export const learnDefinitions = (source: string, tree: Root) => {
	known = { source, lines: linesIn(tree) };
	return known.lines;
};

export const definitionsIn = (source: string) =>
	known?.source === source
		? known.lines
		: learnDefinitions(source, parseMdx(source));
