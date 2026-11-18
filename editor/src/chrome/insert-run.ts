import {
	NodeSelection,
	Selection,
	TextSelection,
	type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { selectBlock } from "./blocks";
import { insertEmoji } from "./component-commands";
import { planInsertPosition, type InsertOrigin } from "./insert-plan";
import type { Insertable, Placement } from "./insertables";
import { QUERY_TIME } from "../plugins/trigger-state";

export type BlockRow = Extract<Insertable, { kind: "block" }>;

const dropSlash = (tr: Transaction, origin: InsertOrigin) => {
	if (origin.slash) tr.delete(origin.slash.from, origin.slash.to);
	return tr;
};

const caretInto = (
	tr: Transaction,
	at: number,
	node: PmNode,
	select = false,
) => {
	if (select || node.isAtom) {
		if (node.isTextblock || NodeSelection.isSelectable(node))
			return tr.setSelection(selectBlock(tr.doc, at, node));
		return tr.setSelection(Selection.near(tr.doc.resolve(at + node.nodeSize)));
	}
	return tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)));
};

export const placeNode = (
	view: EditorView,
	origin: InsertOrigin,
	node: PmNode,
	placement: Placement,
	select = false,
) => {
	const plan = planInsertPosition(view.state, origin, node.type, placement);
	if (!plan) return null;
	const tr = dropSlash(view.state.tr, origin);
	if (origin.slash) tr.setTime(QUERY_TIME);
	const at = tr.mapping.map(plan.from, -1);
	tr.replaceWith(at, Math.max(at, tr.mapping.map(plan.to, 1)), node);
	view.dispatch(caretInto(tr, at, node, select).scrollIntoView());
	return at;
};

export const insertRow = (
	view: EditorView,
	row: BlockRow,
	origin: InsertOrigin,
) => placeNode(view, origin, row.create(), row.placement, row.select);

const caretAtOrigin = (view: EditorView, origin: InsertOrigin) => {
	const tr = dropSlash(view.state.tr, origin);
	const caret = origin.slash?.from ?? origin.caret;
	if (caret !== undefined && caret <= tr.doc.content.size)
		return tr.setSelection(TextSelection.near(tr.doc.resolve(caret)));
	const node = tr.doc.nodeAt(origin.pos);
	const end = origin.pos + (node?.nodeSize ?? 0);
	return tr.setSelection(TextSelection.near(tr.doc.resolve(end - 1), -1));
};

export const consumeQuery = (
	view: EditorView,
	origin: InsertOrigin,
): InsertOrigin => {
	if (!origin.slash) return origin;
	view.dispatch(caretAtOrigin(view, origin));
	return { pos: origin.pos, above: origin.above, caret: origin.slash.from };
};

export const runAtOrigin = (
	view: EditorView,
	origin: InsertOrigin,
	run: (view: EditorView) => unknown,
) => {
	view.dispatch(caretAtOrigin(view, origin));
	run(view);
	view.focus();
};

export const placeEmojiAt = (
	view: EditorView,
	origin: InsertOrigin,
	code: string,
	inline: boolean,
) => {
	if (inline) view.dispatch(caretAtOrigin(view, origin));
	else placeNode(view, origin, schema.nodes.paragraph.create(), "nest");
	insertEmoji(code)(view.state, view.dispatch);
	view.focus();
};

export const restoreOrigin = (view: EditorView, origin: InsertOrigin) => {
	if (!view.isDestroyed) runAtOrigin(view, origin, () => undefined);
};
