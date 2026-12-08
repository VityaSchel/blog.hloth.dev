import {
	NodeSelection,
	Plugin,
	TextSelection,
	type EditorState,
	type Transaction,
	type Selection,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { ResolvedPos } from "prosemirror-model";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import { typesAfterSelection } from "../mdx-doc/schema/inline-image";
import { syncFootnotes } from "./footnote-sync";
import { dropsIntoFootnotes } from "./drop-guard";
import { inCodeBlock } from "../chrome/convert-steps";
import { physicalCode } from "../commands/key-codes";
import { openSettings, paragraphAt } from "./key-exits";
import { wholeComponentRange, type Range } from "./component-marks";
import { isBlockSelection } from "./block-selection";
import { blockSelectionKeyDown } from "./block-selection-keys";
import { pointerSelection } from "./block-selection-pointer";
import { clickIntoBlocks, shiftClick } from "./block-selection-extend";
import {
	copyBlocks,
	cutBlocks,
	pasteBlocks,
} from "./block-selection-clipboard";
import {
	blockSelectionAttributes,
	blockSelectionView,
} from "./block-selection-view";

const STRUCTURAL = new Set(["Enter", "Backspace", "Delete"]);

const blockSelected = (selection: Selection) =>
	selection instanceof NodeSelection &&
	!selection.node.isTextblock &&
	!selection.node.isInline;

const PASSTHROUGH = new Set(["a", "c", "x", "y", "z"]);
const NODE_PASSTHROUGH = new Set([...PASSTHROUGH, "v", "slash"]);

const componentSelected = (selection: Selection) =>
	selection instanceof NodeSelection && isComponentBlock(selection.node);

const typing = (event: KeyboardEvent) =>
	event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey;

const modified = (event: KeyboardEvent) =>
	event.shiftKey || event.metaKey || event.ctrlKey || event.altKey;

const letterOf = (event: KeyboardEvent) =>
	/^[a-z]$/i.test(event.key)
		? event.key.toLowerCase()
		: physicalCode(event).replace(/^Key/, "").toLowerCase();

const clipboardOrHistory = (event: KeyboardEvent, allowed: Set<string>) => {
	if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
	const letter = letterOf(event);
	return event.shiftKey ? letter === "z" : allowed.has(letter);
};

const paragraphAfter = (state: EditorState) =>
	paragraphAt(state, state.selection.to);

const paragraphAfterBlock = (state: EditorState, range: Range) =>
	paragraphAt(state, state.doc.resolve(range.from).after());

const MARK_KEYS = new Set(["b", "i", "u", "e", "k"]);
const SHIFTED_MARK_KEYS = new Set(["x", "h"]);

const markShortcut = (event: KeyboardEvent) =>
	(event.metaKey || event.ctrlKey) &&
	!event.altKey &&
	(event.shiftKey ? SHIFTED_MARK_KEYS : MARK_KEYS).has(letterOf(event));

const shortcut = (event: KeyboardEvent, allowed = PASSTHROUGH) =>
	event.key.length === 1 && !clipboardOrHistory(event, allowed);

const run = (view: EditorView, tr: Transaction | null) => {
	if (tr) view.dispatch(tr);
	return true;
};

const removeComponent = (state: EditorState, range: Range): Transaction => {
	const $from = state.doc.resolve(range.from);
	const alone = $from.start() === range.from && $from.end() === range.to;
	const from = alone ? $from.before() : range.from;
	const to = alone ? $from.after() : range.to;
	const tr = state.tr.delete(from, to);
	return tr
		.setSelection(
			TextSelection.near(tr.doc.resolve(Math.min(from, tr.doc.content.size))),
		)
		.scrollIntoView();
};

const footnoteSelected = (selection: Selection) =>
	selection instanceof NodeSelection &&
	selection.node.type === schema.nodes.footnoteReference;

const caretAfter = (view: EditorView) => {
	const { state } = view;
	view.dispatch(
		state.tr.setSelection(TextSelection.create(state.doc, state.selection.to)),
	);
	return false;
};

const typeAfterFootnote = (view: EditorView, text: string) => {
	const { state } = view;
	if (!typesAfterSelection(state.selection)) return false;
	const at = state.selection.to;
	const tr = state.tr.insertText(text, at);
	view.dispatch(
		tr.setSelection(TextSelection.create(tr.doc, at + text.length)),
	);
	return true;
};

const keptNodeSelection = (
	view: EditorView,
	$anchor: ResolvedPos,
	$head: ResolvedPos,
) => {
	const { selection } = view.state;
	return selection instanceof NodeSelection &&
		$anchor.doc === selection.$from.doc &&
		Math.min($anchor.pos, $head.pos) === selection.from &&
		Math.max($anchor.pos, $head.pos) === selection.to
		? selection
		: null;
};

export const selectionGuard = () =>
	new Plugin({
		appendTransaction: syncFootnotes,
		view: blockSelectionView,
		props: {
			attributes: blockSelectionAttributes,
			createSelectionBetween: (view, $anchor, $head) =>
				pointerSelection(view, $anchor, $head) ??
				keptNodeSelection(view, $anchor, $head),
			handleDOMEvents: {
				copy: copyBlocks,
				cut: cutBlocks,
				mousedown: shiftClick,
			},
			handleClick: clickIntoBlocks,
			handleTextInput: (view, _from, _to, text) =>
				typeAfterFootnote(view, text) ||
				blockSelected(view.state.selection) ||
				isBlockSelection(view.state.selection) ||
				wholeComponentRange(view.state) !== null,
			handlePaste(view, event) {
				if (pasteBlocks(view, event)) return true;
				if (blockSelected(view.state.selection))
					run(view, paragraphAfter(view.state));
				return false;
			},
			handleDrop: (view, event) =>
				(blockSelected(view.state.selection) && !view.dragging) ||
				dropsIntoFootnotes(view, event),
			handleKeyDown(view, event) {
				const { state } = view;
				if (blockSelectionKeyDown(view, event)) return true;
				if (markShortcut(event) && inCodeBlock(state.selection)) return true;
				if (event.key === "Enter" && footnoteSelected(state.selection))
					return caretAfter(view);
				if (
					componentSelected(state.selection) &&
					STRUCTURAL.has(event.key) &&
					modified(event)
				)
					return true;
				if (blockSelected(state.selection))
					return event.key === "Enter"
						? openSettings(state, view.dispatch, view) ||
								run(view, paragraphAfter(state))
						: typing(event) ||
								(componentSelected(state.selection) &&
									shortcut(event, NODE_PASSTHROUGH));
				const range = wholeComponentRange(state);
				if (!range) return false;
				if (event.key.length === 1) return shortcut(event);
				if (!STRUCTURAL.has(event.key)) return false;
				if (modified(event)) return true;
				return run(
					view,
					event.key === "Enter"
						? paragraphAfterBlock(state, range)
						: removeComponent(state, range),
				);
			},
		},
	});
