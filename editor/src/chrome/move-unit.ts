import { NodeSelection, type EditorState } from "prosemirror-state";
import type { ResolvedPos } from "prosemirror-model";
import { isBlockSelection } from "../plugins/block-selection";
import type { BlockRange } from "../plugins/block-selection-range";

export type MoveUnit = BlockRange | "native" | "none";

const FOOTNOTES = new Set(["footnotes", "footnoteDefinition"]);

const inFootnotes = ($pos: ResolvedPos) => {
	for (let depth = $pos.depth; depth > 0; depth -= 1)
		if (FOOTNOTES.has($pos.node(depth).type.name)) return true;
	return false;
};

export const moveUnit = (state: EditorState): MoveUnit => {
	const { selection } = state;
	if (isBlockSelection(selection))
		return inFootnotes(selection.$from) ? "none" : selection.range;
	if (!(selection instanceof NodeSelection) || !selection.node.isBlock)
		return "native";
	const { node, from, to, $from } = selection;
	return FOOTNOTES.has(node.type.name) || inFootnotes($from)
		? "none"
		: { from, to };
};
