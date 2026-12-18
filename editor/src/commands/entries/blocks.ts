import type { Command } from "prosemirror-state";
import {
	caretAtEdge,
	clearBlocks,
	deleteBlocks,
	duplicateBlocks,
	enterBlocks,
	indentBlocks,
	moveBlocks,
	selectAllBlocks,
} from "../../chrome/block-selection-commands";
import { sendBlockFeedback } from "../../chrome/block-feedback";
import {
	isBlockSelection,
	keepReturn,
	selectedBlocks,
} from "../../plugins/block-selection";
import {
	extendSelection,
	stepSelection,
} from "../../plugins/block-selection-motion";
import { chromeKey } from "../../plugins/chrome";
import type { CommandEntry } from "../types";

export const blockEntry = (
	id: string,
	label: string,
	keys: string[],
	run: Command,
): CommandEntry => ({
	id,
	label,
	keys,
	when: ["blocks"],
	group: "Blocks",
	run,
});

const moved =
	(motion: typeof stepSelection, direction: -1 | 1): Command =>
	(state, dispatch) => {
		const { selection } = state;
		if (!isBlockSelection(selection)) return false;
		const next = keepReturn(motion(selection, direction), selection);
		if (next) dispatch?.(state.tr.setSelection(next).scrollIntoView());
		return true;
	};

const deleteAnnounced: Command = (state, dispatch, view) => {
	const count = selectedBlocks(state.selection).length;
	const done = deleteBlocks(state, dispatch);
	if (done && dispatch && view)
		sendBlockFeedback(view, { kind: "deleted", count });
	return done;
};

const requestInsert =
	(above: boolean): Command =>
	(state, dispatch) => {
		if (!isBlockSelection(state.selection)) return false;
		dispatch?.(
			state.tr.setMeta(chromeKey, above ? "insert-above" : "insert-below"),
		);
		return true;
	};

export const blockEntries: CommandEntry[] = [
	blockEntry("block.exit", "Back to typing", ["Escape"], clearBlocks),
	blockEntry(
		"block.delete",
		"Delete",
		["Backspace", "Delete"],
		deleteAnnounced,
	),
	blockEntry("block.settings", "Edit", ["Enter"], enterBlocks),
	blockEntry("block.insertBelow", "Insert below", ["/"], requestInsert(false)),
	blockEntry(
		"block.insertAbove",
		"Insert above",
		["Shift-/"],
		requestInsert(true),
	),
	blockEntry("block.duplicate", "Duplicate", ["Mod-d"], duplicateBlocks),
	blockEntry("block.moveUp", "Move up", ["Shift-Mod-ArrowUp"], moveBlocks(-1)),
	blockEntry(
		"block.moveDown",
		"Move down",
		["Shift-Mod-ArrowDown"],
		moveBlocks(1),
	),
	blockEntry(
		"block.selectAll",
		"Select all blocks",
		["Mod-a"],
		selectAllBlocks,
	),
	blockEntry(
		"block.extendUp",
		"Extend up",
		["Shift-ArrowUp"],
		moved(extendSelection, -1),
	),
	blockEntry(
		"block.extendDown",
		"Extend down",
		["Shift-ArrowDown"],
		moved(extendSelection, 1),
	),
	blockEntry(
		"block.previous",
		"Previous block",
		["ArrowUp"],
		moved(stepSelection, -1),
	),
	blockEntry(
		"block.next",
		"Next block",
		["ArrowDown"],
		moved(stepSelection, 1),
	),
	blockEntry(
		"block.caretStart",
		"Caret at the start",
		["ArrowLeft"],
		caretAtEdge(-1),
	),
	blockEntry(
		"block.caretEnd",
		"Caret at the end",
		["ArrowRight"],
		caretAtEdge(1),
	),
	blockEntry("block.indent", "Indent", ["Tab"], indentBlocks(1)),
	blockEntry("block.outdent", "Outdent", ["Shift-Tab"], indentBlocks(-1)),
];
