import type { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { coversBlock, selectedBlocks } from "../plugins/block-selection";
import { watchBlockSelection } from "../plugins/block-selection-view";
import { extendToBlock } from "../plugins/block-selection-extend";

const countAt = (selection: Selection, pos: number) =>
	coversBlock(selection, pos) ? selectedBlocks(selection).length : 0;

export const handleSelection = (view: EditorView) => {
	let selection = $state.raw(view.state.selection);
	$effect(() =>
		watchBlockSelection(view, (state) => (selection = state.selection)),
	);
	return {
		grip: (pos: number) => {
			const count = countAt(selection, pos);
			return count > 1
				? {
						"aria-label": `Block actions, ${count} blocks selected`,
						"data-count": count,
					}
				: { "aria-label": "Block actions" };
		},
		extend: (event: MouseEvent, pos: number | undefined) =>
			event.shiftKey && pos !== undefined && extendToBlock(view, pos),
	};
};
