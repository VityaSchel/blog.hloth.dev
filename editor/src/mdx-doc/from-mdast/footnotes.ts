import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../schema";

export const isDefinition = (node: PmNode) =>
	node.type === schema.nodes.footnoteDefinition;

const isFootnotes = (node: PmNode) => node.type === schema.nodes.footnotes;

export const identifierOf = (node: PmNode) => String(node.attrs.identifier);

export const referenceOrder = (nodes: readonly PmNode[]): string[] => {
	const order = new Set<string>();
	for (const node of nodes)
		node.descendants((child) => {
			if (child.type === schema.nodes.footnoteReference)
				order.add(identifierOf(child));
			return !isDefinition(child);
		});
	return [...order];
};

export const rankByReference = (order: readonly string[]) => (node: PmNode) => {
	const index = order.indexOf(identifierOf(node));
	return index < 0 ? order.length : index;
};

export const hoisted = <T>(
	items: readonly T[],
	nodeOf: (item: T) => PmNode,
) => {
	const main = items.filter((item) => !isDefinition(nodeOf(item)));
	const rankOf = rankByReference(referenceOrder(main.map(nodeOf)));
	const rank = (item: T) => rankOf(nodeOf(item));
	const definitions = items
		.filter((item) => isDefinition(nodeOf(item)))
		.sort((a, b) => rank(a) - rank(b));
	return [...main, ...definitions];
};

export const flattenFootnotes = (nodes: readonly PmNode[]): PmNode[] =>
	nodes.flatMap((node) => {
		if (!isFootnotes(node)) return [node];
		const children: PmNode[] = [];
		node.forEach((child) => children.push(child));
		return children;
	});

export const withFootnotes = (nodes: readonly PmNode[]): PmNode[] => {
	const ordered = hoisted(flattenFootnotes(nodes), (node) => node);
	const main = ordered.filter((node) => !isDefinition(node));
	const definitions = ordered.filter(isDefinition);
	if (!definitions.length) return main;
	return [
		...(main.length ? main : [schema.nodes.paragraph.create()]),
		schema.nodes.footnotes.create(null, definitions),
	];
};
