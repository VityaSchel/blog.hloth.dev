import type { Node as PmNode } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";

export const ADOPT_META = "postkit-adopt";

export const replaceDifference = (
	tr: Transaction,
	at: number,
	current: PmNode,
	next: PmNode,
) => {
	const start = current.content.findDiffStart(next.content);
	if (start === null) return false;
	let { a, b } = current.content.findDiffEnd(next.content)!;
	const overlap = start - Math.min(a, b);
	if (overlap > 0) {
		a += overlap;
		b += overlap;
	}
	tr.replace(at + start, at + a, next.slice(start, b));
	return true;
};

export const adoptDoc = (
	state: EditorState,
	next: PmNode,
): Transaction | null => {
	const tr = state.tr;
	if (!replaceDifference(tr, 0, state.doc, next)) return null;
	return tr.setMeta(ADOPT_META, true).setMeta("addToHistory", false);
};
