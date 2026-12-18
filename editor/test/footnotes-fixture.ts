import { EditorState, TextSelection } from "prosemirror-state";
import { history } from "prosemirror-history";
import { stripSpans } from "../src/mdx-doc/spans";
import { withTrailingParagraph } from "../src/mdx-doc/normalize";
import { createBaseline, docFromBaseline } from "../src/mdx-doc/serialize";
import { selectionGuard } from "../src/plugins/selection-guard";
import { trailingParagraph } from "../src/plugins/trailing";
import { textPos } from "./doc-fixture";

export const SOURCE = `Quote[^1] here.\n\n[^1]: The *talk* at Gopherfest.\n\nAfter.\n`;

export const loaded = (source = SOURCE, trailing = false) => {
	const baseline = createBaseline(source);
	const doc = stripSpans(docFromBaseline(baseline));
	const state = EditorState.create({
		doc: trailing ? withTrailingParagraph(doc) : doc,
		plugins: [
			selectionGuard(),
			history(),
			...(trailing ? [trailingParagraph()] : []),
		],
	});
	return { baseline, state };
};

export const caretAfter = (state: EditorState, text: string) =>
	state.apply(
		state.tr.setSelection(
			TextSelection.create(state.doc, textPos(state.doc, text) + text.length),
		),
	);

export const deleteNodeAt = (state: EditorState, pos: number) => {
	const node = state.doc.nodeAt(pos)!;
	return state.apply(state.tr.delete(pos, pos + node.nodeSize));
};
