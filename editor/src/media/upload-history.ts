import type { Node as PmNode } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";

const LONG_AGO = 1;

export const chainAppend = (tr: Transaction, previous: PmNode | null) => {
	tr.setTime(LONG_AGO);
	return previous === tr.before
		? tr.setMeta("appendedTransaction", tr)
		: closeHistory(tr);
};
