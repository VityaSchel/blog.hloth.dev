import {
	NodeSelection,
	TextSelection,
	type Command,
	type Transaction,
} from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { schema } from "./mdx-doc/schema";
import {
	identifierOf,
	rankByReference,
	referenceOrder,
} from "./mdx-doc/from-mdast/footnotes";
import {
	definitionContent,
	definitionText,
	replaceDefinitionText,
} from "./footnote-text";

type Positions = Map<string, number[]>;

type Footnotes = { references: Positions; definitions: Positions };

const add = (map: Positions, key: string, pos: number) =>
	map.set(key, [...(map.get(key) ?? []), pos]);

const scanned = new WeakMap<PmNode, Footnotes>();

export const footnotesIn = (doc: PmNode): Footnotes => {
	const known = scanned.get(doc);
	if (known) return known;
	const references: Positions = new Map();
	const definitions: Positions = new Map();
	doc.descendants((node, pos) => {
		if (node.type === schema.nodes.footnoteReference)
			add(references, identifierOf(node), pos);
		else if (node.type === schema.nodes.footnoteDefinition)
			add(definitions, identifierOf(node), pos);
	});
	const found = { references, definitions };
	scanned.set(doc, found);
	return found;
};

const nextFootnoteLabel = (doc: PmNode): string => {
	const { references, definitions } = footnotesIn(doc);
	let label = 1;
	while (references.has(String(label)) || definitions.has(String(label)))
		label += 1;
	return String(label);
};

export const footnotesSection = (doc: PmNode) => {
	const node = doc.lastChild;
	return node?.type === schema.nodes.footnotes
		? { node, pos: doc.content.size - node.nodeSize }
		: null;
};

export const definitionAround = ($pos: ResolvedPos): string | null => {
	for (let depth = $pos.depth; depth > 0; depth -= 1) {
		const node = $pos.node(depth);
		if (node.type === schema.nodes.footnoteDefinition)
			return identifierOf(node);
	}
	return null;
};

export const isInFootnotes = (doc: PmNode, pos: number) => {
	const $pos = doc.resolve(pos);
	return $pos.depth > 0 && $pos.node(1).type === schema.nodes.footnotes;
};

export const footnoteOrdinal = (doc: PmNode, identifier: string): number => {
	const section = footnotesSection(doc);
	let ordinal = 0;
	section?.node.forEach((child, _offset, index) => {
		if (!ordinal && identifierOf(child) === identifier) ordinal = index + 1;
	});
	return ordinal || referenceOrder([doc]).indexOf(identifier) + 1;
};

const definition = (label: string, text = "") =>
	schema.nodes.footnoteDefinition.create(
		{ identifier: label, label },
		definitionContent(text),
	);

const placeDefinition = (tr: Transaction, node: PmNode): number => {
	const section = footnotesSection(tr.doc);
	if (!section) {
		const end = tr.doc.content.size;
		tr.insert(end, schema.nodes.footnotes.create(null, node));
		return end + 1;
	}
	const rank = rankByReference(referenceOrder([tr.doc]));
	let pos = section.pos + 1;
	let placed = false;
	section.node.forEach((child) => {
		placed ||= rank(child) > rank(node);
		if (!placed) pos += child.nodeSize;
	});
	tr.insert(pos, node);
	return pos;
};

export const insertFootnote: Command = (state, dispatch) => {
	const { $to } = state.selection;
	const index = $to.index();
	const type = schema.nodes.footnoteReference;
	if (isInFootnotes(state.doc, $to.pos)) return false;
	if (!$to.parent.canReplaceWith(index, index, type)) return false;
	const label = nextFootnoteLabel(state.doc);
	const tr = state.tr.insert(
		$to.pos,
		type.create({ identifier: label, label }),
	);
	const at = placeDefinition(tr, definition(label));
	dispatch?.(
		tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView(),
	);
	return true;
};

const definitionAt = (doc: PmNode, identifier: string) => {
	const [pos] = footnotesIn(doc).definitions.get(identifier) ?? [];
	return pos === undefined ? null : { pos, node: doc.nodeAt(pos)! };
};

export const footnoteText = (doc: PmNode, identifier: string): string => {
	const found = definitionAt(doc, identifier);
	return found ? definitionText(found.node) : "";
};

export const setFootnoteText =
	(identifier: string, text: string): Command =>
	(state, dispatch) => {
		const found = definitionAt(state.doc, identifier);
		const tr = found
			? replaceDefinitionText(state.tr, found.pos, text)
			: state.tr;
		if (!found) placeDefinition(tr, definition(identifier, text));
		if (!tr.docChanged) return false;
		dispatch?.(tr);
		return true;
	};

export const revealReference =
	(identifier: string): Command =>
	(state, dispatch) => {
		const [pos] = footnotesIn(state.doc).references.get(identifier) ?? [];
		if (pos === undefined) return false;
		dispatch?.(
			state.tr
				.setSelection(NodeSelection.create(state.doc, pos))
				.scrollIntoView(),
		);
		return true;
	};
