import { isHistoryTransaction } from "prosemirror-history";
import type { Transaction } from "prosemirror-state";
import type { Decoration, DecorationSet } from "prosemirror-view";

export type Anchored = { id: number; pos: number; home?: number };

type Spec<P extends Anchored> = { id: number; placeholder: P };

const specOf = <P extends Anchored>(decoration: Decoration) =>
	decoration.spec as Spec<P>;

const restoredAt = (tr: Transaction, at: number, home: number) => {
	const from = tr.mapping.map(at, -1);
	const to = tr.mapping.map(at, 1);
	return to > from && to - from >= home ? from + home : null;
};

export const mapCards = <P extends Anchored>(
	set: DecorationSet,
	tr: Transaction,
	widget: (placeholder: P) => Decoration,
) => {
	if (!tr.docChanged) return set;
	const before = set.find();
	const lost = new Set<number>();
	const mapped = set.map(tr.mapping, tr.doc, {
		onRemove: (spec) => lost.add((spec as Spec<P>).id),
	});
	const restoring = isHistoryTransaction(tr);
	const stale: Decoration[] = [];
	const moved: Decoration[] = [];
	for (const decoration of before) {
		const { id, placeholder } = specOf<P>(decoration);
		if (lost.has(id)) {
			const pos = tr.mapping.map(decoration.from, -1);
			const start = tr.mapping.invert().map(pos, -1);
			moved.push(
				widget({ ...placeholder, pos, home: decoration.from - start }),
			);
			continue;
		}
		if (!restoring || placeholder.home === undefined) continue;
		const pos = restoredAt(tr, decoration.from, placeholder.home);
		if (pos === null) continue;
		stale.push(...mapped.find(undefined, undefined, (spec) => spec.id === id));
		moved.push(widget({ ...placeholder, pos, home: undefined }));
	}
	return moved.length ? mapped.remove(stale).add(tr.doc, moved) : mapped;
};
