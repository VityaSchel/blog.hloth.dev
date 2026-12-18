import { Plugin, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import { selectionHighlightKey } from "./selection-highlight";
import { splitOfferSpec } from "../nodeviews/split-offer";

const HINT = "Type '/' for commands";

const SILENT = new Set([
	schema.nodes.tableCell,
	schema.nodes.footnoteDefinition,
	schema.nodes.footnotes,
]);

const hintFor = (state: EditorState) => {
	const { selection } = state;
	const { $from } = selection;
	if (!selection.empty || selectionHighlightKey.getState(state)) return null;
	if ($from.parent.type !== schema.nodes.paragraph) return null;
	if ($from.parent.content.size > 0 || $from.depth === 0) return null;
	for (let depth = $from.depth - 1; depth > 0; depth -= 1)
		if (SILENT.has($from.node(depth).type)) return null;
	const owner = $from.node(-1);
	if (isComponentBlock(owner) && owner.type.spec.content === "paragraph?")
		return null;
	return Decoration.node($from.before(), $from.after(), {
		class: "postkit-placeholder-hint",
		"data-placeholder": HINT,
	});
};

export const emptyLineHint = () =>
	new Plugin({
		...splitOfferSpec(),
		props: {
			decorations: (state) => {
				const hint = hintFor(state);
				return hint ? DecorationSet.create(state.doc, [hint]) : null;
			},
		},
	});
