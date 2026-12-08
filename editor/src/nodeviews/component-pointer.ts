import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { requestChrome } from "../plugins/chrome";
import { shiftExtends } from "../plugins/block-selection-extend";
import { claimPress } from "./claim-press";
import { pickOnPointer } from "../media/item-pick";
import { holdContextPress } from "./context-press";

export const selectOnPointer = (
	view: EditorView,
	event: Event,
	pos: number | undefined,
	blank: boolean,
) => {
	if (holdContextPress(event)) return true;
	if (pickOnPointer(view, event, pos)) return true;
	if (shiftExtends(view, event, pos)) return true;
	claimPress(event);
	if (pos === undefined) return true;
	view.focus();
	const { state } = view;
	const selection = NodeSelection.create(state.doc, pos);
	const again = state.selection.eq(selection);
	view.dispatch(state.tr.setSelection(selection));
	if (again) requestChrome(view, blank ? "inspect" : "reveal");
	return true;
};
