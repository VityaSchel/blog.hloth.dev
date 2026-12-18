import { Plugin, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { keydownHandler } from "prosemirror-keymap";
import { keymapFor } from "../commands/registry";
import { platform } from "../commands/platform";
import { physicalCode } from "../commands/key-codes";
import { revealCell } from "../nodeviews/gallery-cells";
import { isItemSelection } from "./item-selection";

const PASS = new Set(["a", "c", "x", "z", "y"]);

const passes = (event: KeyboardEvent) =>
	(event.metaKey || event.ctrlKey) &&
	!event.altKey &&
	PASS.has(physicalCode(event).replace(/^Key/, "").toLowerCase());

let itemKeys: ReturnType<typeof keydownHandler> | null = null;

const picked = (state: EditorState) =>
	isItemSelection(state.selection) ? state.selection.positions : [];

const reveal = (view: EditorView, positions: number[]) => {
	for (const pos of positions) {
		const dom = pos < view.state.doc.content.size ? view.nodeDOM(pos) : null;
		if (dom instanceof HTMLElement && dom.classList.contains("postkit-cell"))
			revealCell(dom);
	}
};

const headItem = (view: EditorView) => {
	const { selection } = view.state;
	if (!isItemSelection(selection)) return null;
	const at = selection.indices.indexOf(selection.headIndex);
	const dom = view.nodeDOM(selection.positions[at]);
	return dom instanceof Element ? dom : null;
};

const scrollToHead = (view: EditorView) => {
	const head = headItem(view);
	head?.scrollIntoView({ block: "nearest", inline: "nearest" });
	return head !== null;
};

export const itemSelectionPlugin = () =>
	new Plugin({
		props: {
			decorations: (state) => {
				const { selection } = state;
				if (!isItemSelection(selection)) return null;
				return DecorationSet.create(
					state.doc,
					selection.positions.map((pos, index) =>
						Decoration.node(pos, pos + selection.items[index].nodeSize, {
							class: "is-picked",
						}),
					),
				);
			},
			handleKeyDown: (view, event) => {
				if (!isItemSelection(view.state.selection)) return false;
				itemKeys ??= keydownHandler(keymapFor("carousel-item", platform));
				if (itemKeys(view, event)) return true;
				return !passes(event);
			},
			handleTextInput: (view) => isItemSelection(view.state.selection),
			handlePaste: (view) => isItemSelection(view.state.selection),
			handleScrollToSelection: scrollToHead,
		},
		view: () => ({
			update: (view, previous) => {
				if (view.state.selection.eq(previous.selection)) return;
				reveal(view, [...picked(previous), ...picked(view.state)]);
			},
		}),
	});
