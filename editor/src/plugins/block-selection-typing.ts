import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { isComponentBlock } from "../mdx-doc/schema";
import { isBlockSelection, type BlockSelection } from "./block-selection";
import { headBlock, returnCaret } from "../chrome/block-mode-exit";
import { sendBlockFeedback } from "../chrome/block-feedback";

export type TypingOutcome = "typed" | "hint";

const typesThrough = (node: PmNode) =>
	!isComponentBlock(node) &&
	(node.isTextblock ||
		(node.type.name === "listItem" &&
			node.childCount === 1 &&
			node.firstChild!.isTextblock));

export const singleTextBlock = (selection: BlockSelection) => {
	const blocks = selection.blocks;
	return blocks.length === 1 && typesThrough(blocks[0].node);
};

export const printable = (event: KeyboardEvent) =>
	event.key.length === 1 && !event.metaKey && !event.ctrlKey;

const insert = (view: EditorView, text: string) => {
	const { from, to } = view.state.selection;
	const typed = () => view.state.tr.insertText(text, from, to);
	const handled = view.someProp("handleTextInput", (handle) =>
		handle(view, from, to, text, typed),
	);
	if (!handled) view.dispatch(typed());
};

export const typeInBlocks = (
	view: EditorView,
	text: string,
): TypingOutcome | null => {
	const { selection } = view.state;
	if (!isBlockSelection(selection)) return null;
	if (!singleTextBlock(selection)) {
		sendBlockFeedback(view, { kind: "hint", pos: headBlock(selection).pos });
		return "hint";
	}
	view.dispatch(view.state.tr.setSelection(returnCaret(selection)));
	insert(view, text);
	return "typed";
};
