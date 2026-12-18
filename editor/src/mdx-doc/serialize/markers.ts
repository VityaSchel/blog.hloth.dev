import type { Nodes } from "mdast";
import { stringifyOptions } from "../processor";

type Marker = "*" | "_";

export type Markers = { emphasis: Marker; strong: Marker };

export const DEFAULT_MARKERS: Markers = {
	emphasis: stringifyOptions.emphasis,
	strong: stringifyOptions.strong,
};

const markerAt = (source: string, node: Nodes): Marker | undefined => {
	const char = source[node.position?.start.offset ?? -1];
	return char === "*" || char === "_" ? char : undefined;
};

export const markersOf = (
	nodes: Nodes[],
	source: string,
	fallback: Markers = DEFAULT_MARKERS,
): Markers => {
	const found: Partial<Markers> = {};
	const walk = (node: Nodes) => {
		if (found.emphasis && found.strong) return;
		if (node.type === "emphasis" || node.type === "strong")
			found[node.type] ??= markerAt(source, node);
		if ("children" in node) for (const child of node.children) walk(child);
	};
	for (const node of nodes) walk(node);
	return { ...fallback, ...found };
};
