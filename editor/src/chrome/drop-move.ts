import {
	TextSelection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { canJoin } from "prosemirror-transform";
import { fitsOneLine } from "../mdx-doc/line";
import { selectBlock } from "./blocks";
import { itemAround, settleSpread } from "./drop-lists";
import {
	list,
	planDrop,
	removalRange,
	type Placement,
	type Plan,
} from "./drop-rules";

const selectionAt = (tr: Transaction, at: number, plan: Plan) => {
	const node = tr.doc.nodeAt(at);
	return !node || plan.converted || plan.content.childCount !== 1
		? TextSelection.near(tr.doc.resolve(at + 1))
		: selectBlock(tr.doc, at, node);
};

const mergeable = (before: PmNode | null, after: PmNode | null) =>
	before?.type === list &&
	after?.type === list &&
	before.attrs.ordered === after.attrs.ordered;

const joinLists = (tr: Transaction, positions: number[]) => {
	let pending = [...positions];
	while (pending.length) {
		const [pos, ...rest] = pending;
		const steps = tr.steps.length;
		const $pos = tr.doc.resolve(pos);
		if (mergeable($pos.nodeBefore, $pos.nodeAfter) && canJoin(tr.doc, pos))
			tr.join(pos);
		const mapping = tr.mapping.slice(steps);
		pending = rest.map((next) => mapping.map(next));
	}
};

const unfoldLines = (tr: Transaction, pos: number) => {
	const $pos = tr.doc.resolve(pos);
	for (let depth = $pos.depth; depth > 0; depth -= 1) {
		const node = $pos.node(depth);
		if (typeof node.attrs.oneLine === "number" && !fitsOneLine(node))
			tr.setNodeMarkup($pos.before(depth), undefined, {
				...node.attrs,
				oneLine: null,
			});
	}
};

export const dropBlock = (
	state: EditorState,
	source: number,
	placement: Placement,
): Transaction | null => {
	const plan = planDrop(state.doc, source, placement);
	if (!plan || plan.noop) return null;
	const tr = state.tr;
	let at = plan.at;
	if (plan.split) {
		const start = plan.split.attrs.ordered ? 1 : null;
		const attrs = { ...plan.split.attrs, start, sourceStart: null };
		tr.split(at, 1, [{ type: list, attrs: { ...attrs, sourceEnd: null } }]);
		at += 1;
	}
	tr.insert(at, plan.content);
	const inserted = tr.steps.length;
	const range = removalRange(tr.doc, tr.mapping.map(source, 1));
	if (!range) return null;
	tr.delete(range.from, range.to);
	const removed = tr.steps.length;
	const placed = tr.mapping.slice(inserted);
	const start = placed.map(at, 1);
	const end = placed.map(at + plan.content.size, -1);
	const joined = tr.steps.length;
	joinLists(tr, [end, start, range.from]);
	const landed = tr.mapping.slice(joined).map(start, 1);
	unfoldLines(tr, landed);
	const vacated = tr.mapping.slice(removed).map(range.from, -1);
	const items = [itemAround(tr.doc, landed), itemAround(tr.doc, vacated)];
	for (const item of new Set(items)) if (item !== null) settleSpread(tr, item);
	return tr.setSelection(selectionAt(tr, landed, plan)).scrollIntoView();
};
