import {
	Selection,
	TextSelection,
	type Command,
	type EditorState,
} from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { liftListItem } from "prosemirror-schema-list";
import { schema } from "../mdx-doc/schema";
import { sourceOf } from "../mdx-doc/glyphs";
import { footnoteLabel } from "../mdx-doc/schema/nodes";
import { repeat } from "./command-chain";
import { inQuote } from "./quote-steps";
import { reorderList } from "./wrapper-commands";

const { codeBlock, listItem, paragraph } = schema.nodes;

export const inCodeBlock = ({ $from, $to }: Selection) =>
	$from.parent.type.spec.code === true && $from.sameParent($to);

export const codeOnly = (state: EditorState) => {
	const { from, to, empty } = state.selection;
	if (empty) return false;
	let coded = 0;
	let other = 0;
	state.doc.nodesBetween(from, to, (node) => {
		if (!node.isText) return;
		if (schema.marks.code.isInSet(node.marks)) coded += 1;
		else other += 1;
	});
	return coded > 0 && other === 0;
};

export const containerOf = ($pos: ResolvedPos) =>
	$pos.depth > 0 ? $pos.node(-1).type : null;

export const inListItem = (state: EditorState) =>
	containerOf(state.selection.$from) === listItem;

export const leaveLists: Command = repeat(liftListItem(listItem), inListItem);

export const codeToParagraphs: Command = (state, dispatch) => {
	const { $from } = state.selection;
	if ($from.parent.type !== codeBlock) return false;
	const lines = $from.parent.textContent.split("\n");
	const blocks = lines.map((line) =>
		paragraph.create(null, line ? schema.text(line) : null),
	);
	const start = $from.before();
	const tr = state.tr.replaceWith(start, $from.after(), blocks);
	const end = start + blocks.reduce((size, block) => size + block.nodeSize, 0);
	dispatch?.(tr.setSelection(TextSelection.create(tr.doc, start + 1, end - 1)));
	return true;
};

const leafText = (leaf: PmNode) => {
	if (leaf.type === schema.nodes.hardBreak) return "\n";
	if (leaf.type === schema.nodes.footnoteReference)
		return `[^${footnoteLabel(leaf)}]`;
	return "";
};

const plainText = (block: PmNode) => {
	let text = "";
	block.forEach((child) => {
		text += child.isText ? sourceOf(child) : leafText(child);
	});
	return text;
};

export const toCode: Command = (state, dispatch) => {
	const { $from, $to } = state.selection;
	const range = $from.blockRange($to);
	if (!range || !$from.parent.isTextblock || inQuote($from)) return false;
	const siblings: PmNode[] = [];
	for (let index = range.startIndex; index < range.endIndex; index += 1)
		siblings.push(range.parent.child(index));
	const merged = siblings.every((node) => node.isTextblock);
	const blocks = merged ? siblings : [$from.parent];
	const from = merged ? range.start : $from.before();
	const to = merged ? range.end : $from.after();
	const text = blocks.map(plainText).join("\n");
	const code = codeBlock.create(null, text ? schema.text(text) : null);
	const tr = state.tr.replaceWith(from, to, code);
	dispatch?.(tr.setSelection(TextSelection.create(tr.doc, from + 1)));
	return true;
};

export const setOrdering =
	(ordered: boolean): Command =>
	(state, dispatch) => {
		const tr = reorderList(state, state.selection.$from.before(-2), ordered);
		if (!tr) return false;
		dispatch?.(tr);
		return true;
	};
