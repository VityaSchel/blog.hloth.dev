import {
	NodeSelection,
	TextSelection,
	type Command,
	type EditorState,
	type Selection,
	type Transaction,
} from "prosemirror-state";
import {
	hasSettings,
	isComponentBlock,
	schema,
	specForNode,
} from "../mdx-doc/schema";
import { requestChrome } from "./chrome";
import { paragraphBeside } from "../chrome/blocks";
import { isAlbum } from "../media/carousel";

export const caretAtEdge = ({ empty, $from }: Selection, direction: -1 | 1) =>
	empty &&
	$from.parentOffset === (direction < 0 ? 0 : $from.parent.content.size);

export const paragraphAt = (
	state: EditorState,
	after: number,
): Transaction | null => {
	const $after = state.doc.resolve(after);
	const index = $after.index();
	if (!$after.parent.canReplaceWith(index, index, schema.nodes.paragraph))
		return null;
	return paragraphBeside(state.tr, after).scrollIntoView();
};

export const openSettings: Command = (state, _dispatch, view) => {
	const { selection } = state;
	if (!(selection instanceof NodeSelection)) return false;
	if (!hasSettings(specForNode(selection.node.type.name))) return false;
	return view ? requestChrome(view, "inspect") : true;
};

export const openBlockMenu: Command = (_state, _dispatch, view) =>
	view ? requestChrome(view, "block") : true;

const KEEPS_TAB = new Set([
	schema.nodes.listItem,
	schema.nodes.tableCell,
	schema.nodes.codeBlock,
]);

export const keepTab: Command = (state) => {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 0; depth -= 1)
		if (KEEPS_TAB.has($from.node(depth).type)) return true;
	return false;
};

export const collapseTextSelection: Command = (state, dispatch) => {
	const { selection } = state;
	if (!(selection instanceof TextSelection) || selection.empty) return false;
	if (selection.$from.parent.type.spec.code) return false;
	dispatch?.(
		state.tr.setSelection(TextSelection.create(state.doc, selection.head)),
	);
	return true;
};

export const exitCaption: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.depth < 2 || !$from.parent.isTextblock) return false;
	if ($from.parentOffset !== $from.parent.content.size) return false;
	const figure = $from.node(-1);
	const index = $from.index(-1);
	if (!isComponentBlock(figure) || index !== figure.childCount - 1)
		return false;
	if (figure.canReplaceWith(index + 1, index + 1, schema.nodes.paragraph))
		return false;
	const tr = paragraphAt(state, $from.after(isAlbum($from.node(-2)) ? -2 : -1));
	if (!tr) return false;
	dispatch?.(tr);
	return true;
};
