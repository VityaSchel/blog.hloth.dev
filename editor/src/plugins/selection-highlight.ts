import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { Decoration, DecorationSet } from "prosemirror-view";

export const selectionHighlightKey = new PluginKey<boolean>(
	"postkitSelectionHighlight",
);

const setBlurred = (view: EditorView, blurred: boolean) => {
	if (selectionHighlightKey.getState(view.state) !== blurred)
		view.dispatch(view.state.tr.setMeta(selectionHighlightKey, blurred));
	return false;
};

export const selectionHighlight = (): Plugin<boolean> =>
	new Plugin<boolean>({
		key: selectionHighlightKey,
		state: {
			init: () => false,
			apply: (transaction, blurred) => {
				const meta = transaction.getMeta(selectionHighlightKey);
				return typeof meta === "boolean" ? meta : blurred;
			},
		},
		props: {
			handleDOMEvents: {
				blur: (view) => setBlurred(view, true),
				focus: (view) => setBlurred(view, false),
			},
			decorations: (state) => {
				const { selection } = state;
				if (!selectionHighlightKey.getState(state)) return null;
				if (!(selection instanceof TextSelection) || selection.empty)
					return null;
				return DecorationSet.create(state.doc, [
					Decoration.inline(selection.from, selection.to, {
						class: "postkit-selection",
					}),
				]);
			},
		},
	});
