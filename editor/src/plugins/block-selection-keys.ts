import { TextSelection, type Command } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "./block-selection";
import { rangeAt } from "./block-selection-range";
import { printable, typeInBlocks } from "./block-selection-typing";
import { selectAllBlocks } from "../chrome/block-selection-commands";
import { blockEntries } from "../commands/entries/blocks";
import { restyleEntries } from "../chrome/block-restyle";
import type { CommandEntry } from "../commands/types";
import { entryFor } from "../commands/match";
import { platform } from "../commands/platform";

export const selectCaretBlock: Command = (state, dispatch) => {
	const { selection } = state;
	if (!(selection instanceof TextSelection) || !selection.empty) return false;
	const range = rangeAt(state.doc, selection.from);
	if (!range) return false;
	dispatch?.(
		state.tr.setSelection(
			BlockSelection.create(state.doc, range, false, selection.head),
		),
	);
	return true;
};

export const selectAllStep: Command = (state, dispatch) => {
	const { selection } = state;
	if (isBlockSelection(selection)) return selectAllBlocks(state, dispatch);
	const { $from, $to } = selection;
	const block = $from.parent;
	const whole =
		$from.sameParent($to) &&
		block.isTextblock &&
		block.content.size > 0 &&
		($from.parentOffset > 0 || $to.parentOffset < block.content.size);
	if (!whole) return selectAllBlocks(state, dispatch);
	const start = $from.start();
	dispatch?.(
		state.tr.setSelection(
			TextSelection.create(state.doc, start, start + block.content.size),
		),
	);
	return true;
};

let blockKeys: CommandEntry[] | null = null;

const keysInBlocks = () =>
	(blockKeys ??= [...blockEntries, ...restyleEntries()]);

export const blockSelectionKeyDown = (
	view: EditorView,
	event: KeyboardEvent,
) => {
	if (!isBlockSelection(view.state.selection) || event.isComposing)
		return false;
	const entry = entryFor(event, keysInBlocks(), platform);
	if (entry?.run) {
		entry.run(view.state, view.dispatch, view);
		return true;
	}
	return printable(event) && typeInBlocks(view, event.key) !== null;
};
