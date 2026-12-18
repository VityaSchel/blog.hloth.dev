import { Selection, TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { isComponentBlock } from "../mdx-doc/schema";
import {
	isBlockSelection,
	type BlockSelection,
} from "../plugins/block-selection";

const inFootnotes = (selection: Selection) =>
	selection.$from.depth > 0 &&
	selection.$from.node(1).type.name === "footnotes";

const textblockFrom = (doc: PmNode, pos: number, direction: -1 | 1) => {
	const found = Selection.findFrom(doc.resolve(pos), direction, true);
	return found && !inFootnotes(found) ? found : null;
};

const caretAt = (doc: PmNode, pos: number) => {
	if (pos < 0 || pos > doc.content.size) return null;
	const $pos = doc.resolve(pos);
	return $pos.parent.inlineContent ? TextSelection.create(doc, pos) : null;
};

export const headBlock = (selection: BlockSelection) => {
	const blocks = selection.blocks;
	return selection.headFirst ? blocks[0] : blocks[blocks.length - 1];
};

export const blockModeHead = (selection: Selection) =>
	isBlockSelection(selection) ? (headBlock(selection)?.pos ?? null) : null;

export const besideComponent = (doc: PmNode, pos: number, end: number) =>
	textblockFrom(doc, end, 1) ??
	textblockFrom(doc, pos, -1) ??
	Selection.near(doc.resolve(end));

export const returnCaret = (selection: BlockSelection): Selection => {
	const doc = selection.$from.doc;
	const back =
		selection.returnTo === null ? null : caretAt(doc, selection.returnTo);
	if (back) return back;
	const head = headBlock(selection);
	if (!head) return Selection.near(selection.$to, -1);
	const end = head.pos + head.node.nodeSize;
	return isComponentBlock(head.node)
		? besideComponent(doc, head.pos, end)
		: TextSelection.near(doc.resolve(end), -1);
};
