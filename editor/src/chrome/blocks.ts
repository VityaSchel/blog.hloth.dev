import {
	NodeSelection,
	TextSelection,
	type Command,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import {
	Fragment,
	type Node as PmNode,
	type ResolvedPos,
} from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { blockDepth } from "./block-scope";
import { trailingPosition } from "../mdx-doc/normalize";
import { coversBlock } from "../plugins/block-selection";
import { opensItemCaption } from "../plugins/carousel-item-guard";
import { captionsInPlace } from "./caption-target";
import {
	deleteBlocks,
	duplicateBlocks,
	forSelection,
	moveBlocks,
} from "./block-selection-commands";

type BlockRange = { pos: number; node: PmNode; index: number };

const rangeAt = (state: EditorState, pos: number): BlockRange | null => {
	const node = state.doc.nodeAt(pos);
	return node ? { pos, node, index: state.doc.resolve(pos).index() } : null;
};

const blockFor = (state: EditorState, pos?: number) =>
	pos === undefined ? topBlock(state) : rangeAt(state, pos);

export const topBlock = (state: EditorState): BlockRange | null => {
	const { selection } = state;
	const $from = selection.$from;
	if (selection instanceof NodeSelection) return rangeAt(state, selection.from);
	return $from.depth === 0
		? null
		: rangeAt(state, $from.before(blockDepth($from)));
};

export const insertionPoint = (state: EditorState) => {
	const block = topBlock(state);
	const end = trailingPosition(state.doc);
	return block ? Math.min(block.pos + block.node.nodeSize, end) : end;
};

export const selectBlock = (doc: PmNode, pos: number, node: PmNode) =>
	node.isTextblock ||
	node.type.name === "listItem" ||
	!NodeSelection.isSelectable(node)
		? TextSelection.near(doc.resolve(pos + 1))
		: NodeSelection.create(doc, pos);

export const selectBlockAt =
	(pos: number): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!node) return false;
		if (coversBlock(state.selection, pos)) return true;
		dispatch?.(state.tr.setSelection(selectBlock(state.doc, pos, node)));
		return true;
	};

const moveOne =
	(direction: -1 | 1) =>
	(pos?: number): Command =>
	(state, dispatch) => {
		const block = blockFor(state, pos);
		if (!block) return false;
		const parent = state.doc.resolve(block.pos).parent;
		const target = block.index + direction;
		if (target < 0 || target >= parent.childCount) return false;
		const shift = parent.child(target).nodeSize * direction;
		const tr = state.tr.delete(block.pos, block.pos + block.node.nodeSize);
		const insertAt = block.pos + shift;
		tr.insert(insertAt, block.node);
		dispatch?.(
			tr
				.setSelection(selectBlock(tr.doc, insertAt, block.node))
				.scrollIntoView(),
		);
		return true;
	};

export const moveBlock = (direction: -1 | 1, pos?: number) =>
	forSelection(moveBlocks(direction), moveOne(direction))(pos);

const duplicateOne =
	(pos?: number): Command =>
	(state, dispatch) => {
		const block = blockFor(state, pos);
		if (!block) return false;
		const after = block.pos + block.node.nodeSize;
		const tr = state.tr.insert(after, block.node);
		dispatch?.(
			tr.setSelection(selectBlock(tr.doc, after, block.node)).scrollIntoView(),
		);
		return true;
	};

const emptiedContainer = ($pos: ResolvedPos) =>
	$pos.depth > 0 &&
	$pos.parent.childCount === 1 &&
	!$pos.parent.type.validContent(Fragment.empty);

const removalRange = (state: EditorState, block: BlockRange) => {
	let $pos = state.doc.resolve(block.pos);
	let range = { from: block.pos, to: block.pos + block.node.nodeSize };
	while (emptiedContainer($pos)) {
		range = { from: $pos.before(), to: $pos.after() };
		$pos = state.doc.resolve(range.from);
	}
	return range;
};

export const duplicateBlockAt = forSelection(duplicateBlocks, duplicateOne);

const deleteOne =
	(pos?: number): Command =>
	(state, dispatch) => {
		const block = blockFor(state, pos);
		if (!block) return false;
		const { from, to } = removalRange(state, block);
		const tr = state.tr.delete(from, to);
		dispatch?.(
			tr
				.setSelection(
					TextSelection.near(
						tr.doc.resolve(Math.min(from, tr.doc.content.size)),
					),
				)
				.scrollIntoView(),
		);
		return true;
	};

export const deleteBlockAt = forSelection(deleteBlocks, deleteOne);

export const insertAfterBlock =
	(node: PmNode, focusInside = true): Command =>
	(state, dispatch) => {
		const at = insertionPoint(state);
		const tr = state.tr.insert(at, node);
		const selection =
			focusInside && !node.isAtom
				? TextSelection.near(tr.doc.resolve(at + 1))
				: selectBlock(tr.doc, at, node);
		dispatch?.(tr.setSelection(selection).scrollIntoView());
		return true;
	};

export const paragraphBeside = (tr: Transaction, pos: number) =>
	tr
		.insert(pos, schema.nodes.paragraph.create())
		.setSelection(TextSelection.create(tr.doc, pos + 1));

export const addCaption =
	(pos: number): Command =>
	(state, dispatch) => {
		if (!captionsInPlace(state.doc, pos)) return false;
		const tr = state.doc.nodeAt(pos)!.childCount
			? state.tr.setSelection(TextSelection.create(state.doc, pos + 2))
			: paragraphBeside(opensItemCaption(state.tr), pos + 1);
		dispatch?.(tr.scrollIntoView());
		return true;
	};

export const emptyParagraphAtCaret = (state: EditorState): PmNode | null => {
	const { $from, empty } = state.selection;
	const block = $from.parent;
	return empty && block.type === schema.nodes.paragraph && !block.childCount
		? block
		: null;
};

export const dropEmptyParagraph =
	(paragraph: PmNode, withCaret = false): Command =>
	(state, dispatch) => {
		let found: number | null = null;
		state.doc.descendants((node, pos) => {
			if (node === paragraph) found = pos;
			return found === null;
		});
		if (found === null || paragraph.childCount) return false;
		const $pos = state.doc.resolve(found);
		const { from, to } = state.selection;
		const inside =
			!withCaret && from > found && to < found + paragraph.nodeSize;
		const index = $pos.index();
		if (inside || !$pos.parent.canReplace(index, index + 1)) return false;
		dispatch?.(state.tr.delete(found, found + paragraph.nodeSize));
		return true;
	};
