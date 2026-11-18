import {
	TextSelection,
	type Command,
	type EditorState,
} from "prosemirror-state";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { isWrapper } from "./block-scope";

export type WrapperKey =
	| "bulletList"
	| "orderedList"
	| "blockquote"
	| "paragraphs";

const { list, listItem } = schema.nodes;

export const wrapperKey = (node: PmNode): WrapperKey => {
	if (node.type !== list) return "blockquote";
	return node.attrs.ordered ? "orderedList" : "bulletList";
};

export const wrapperTargets = (node: PmNode): WrapperKey[] =>
	node.type === list
		? ["bulletList", "orderedList", "paragraphs"]
		: ["blockquote", "paragraphs"];

export const reorderList = (
	state: EditorState,
	pos: number,
	ordered: boolean,
) => {
	const node = state.doc.nodeAt(pos);
	if (node?.type !== list || node.attrs.ordered === ordered) return null;
	const start = ordered ? (node.attrs.start ?? 1) : null;
	return state.tr.setNodeMarkup(pos, undefined, {
		...node.attrs,
		ordered,
		start,
	});
};

const setListKind =
	(pos: number, ordered: boolean): Command =>
	(state, dispatch) => {
		const tr = reorderList(state, pos, ordered);
		if (!tr) return false;
		dispatch?.(tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1))));
		return true;
	};

const unwrapped = (node: PmNode) => {
	const blocks: PmNode[] = [];
	node.forEach((child) => {
		if (child.type === listItem) child.forEach((inner) => blocks.push(inner));
		else blocks.push(child);
	});
	return Fragment.from(blocks);
};

const unwrap =
	(pos: number): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!node || !isWrapper(node)) return false;
		const $pos = state.doc.resolve(pos);
		const blocks = unwrapped(node);
		const index = $pos.index();
		if (!$pos.parent.canReplace(index, index + 1, blocks)) return false;
		const tr = state.tr.replaceWith(pos, pos + node.nodeSize, blocks);
		dispatch?.(
			tr
				.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)))
				.scrollIntoView(),
		);
		return true;
	};

export const turnWrapperInto =
	(pos: number, key: WrapperKey): Command =>
	(state, dispatch, view) => {
		if (key === "paragraphs") return unwrap(pos)(state, dispatch, view);
		if (key === "blockquote") return false;
		return setListKind(pos, key === "orderedList")(state, dispatch, view);
	};
