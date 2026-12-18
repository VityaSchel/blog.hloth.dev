import type { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { coversBlock, selectedBlocks } from "../plugins/block-selection";
import { watchBlockSelection } from "../plugins/block-selection-view";
import { extendToBlock } from "../plugins/block-selection-extend";
import { blockModeHead } from "./block-mode-exit";
import { describeBlock } from "./gutter-grip";

const countAt = (selection: Selection, pos: number) =>
	coversBlock(selection, pos) ? selectedBlocks(selection).length : 0;

export const handleSelection = (view: EditorView) => {
	let selection = $state.raw(view.state.selection);
	$effect(() =>
		watchBlockSelection(view, (state) => (selection = state.selection)),
	);
	return {
		get head() {
			return blockModeHead(selection);
		},
		grip: (pos: number) => {
			const count = countAt(selection, pos);
			const node = view.state.doc.nodeAt(pos);
			return {
				label:
					count > 1
						? `Block actions, ${count} blocks selected`
						: "Block actions",
				"data-count": count > 1 ? count : undefined,
				"aria-description": node ? describeBlock(node) : undefined,
			};
		},
		extend: (event: MouseEvent, pos: number | undefined) =>
			event.shiftKey && pos !== undefined && extendToBlock(view, pos),
	};
};
