import type { EditorState, Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { isHistoryTransaction } from "prosemirror-history";
import { footnotesIn, footnotesSection } from "../footnotes";
import {
	rankByReference,
	referenceOrder,
} from "../mdx-doc/from-mdast/footnotes";

const SYNC = "postkit-footnote-sync";

const skipped = (tr: Transaction) =>
	tr.getMeta(SYNC) ||
	tr.getMeta("addToHistory") === false ||
	isHistoryTransaction(tr);

const orphans = (previous: PmNode, doc: PmNode): number[] => {
	const before = footnotesIn(previous);
	const after = footnotesIn(doc);
	const targets: number[] = [];
	for (const [identifier, positions] of after.definitions)
		if (before.references.has(identifier) && !after.references.has(identifier))
			targets.push(...positions);
	for (const [identifier, positions] of after.references)
		if (
			before.definitions.has(identifier) &&
			!after.definitions.has(identifier)
		)
			targets.push(...positions);
	return targets.sort((a, b) => b - a);
};

const removeOrphans = (tr: Transaction, previous: PmNode) => {
	for (const pos of orphans(previous, tr.doc))
		tr.delete(pos, pos + tr.doc.nodeAt(pos)!.nodeSize);
	const section = footnotesSection(tr.doc);
	if (section && !section.node.childCount)
		tr.delete(section.pos, section.pos + section.node.nodeSize);
};

const orderDefinitions = (tr: Transaction) => {
	const section = footnotesSection(tr.doc);
	if (!section) return;
	const rank = rankByReference(referenceOrder([tr.doc]));
	const current: PmNode[] = [];
	section.node.forEach((child) => current.push(child));
	const sorted = [...current].sort((a, b) => rank(a) - rank(b));
	if (sorted.every((node, index) => node === current[index])) return;
	tr.replaceWith(
		section.pos + 1,
		section.pos + section.node.nodeSize - 1,
		sorted,
	);
};

export const syncFootnotes = (
	transactions: readonly Transaction[],
	previous: EditorState,
	state: EditorState,
): Transaction | null => {
	if (!transactions.some((tr) => tr.docChanged)) return null;
	if (transactions.some(skipped)) return null;
	const tr = state.tr.setMeta(SYNC, true);
	removeOrphans(tr, previous.doc);
	orderDefinitions(tr);
	return tr.docChanged ? tr : null;
};
