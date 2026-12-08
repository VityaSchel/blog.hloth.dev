import type { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { addCaption } from "../../chrome/blocks";
import { captionable } from "../../chrome/caption-target";
import { canSitBeside } from "../../chrome/image-side";
import { flushDrafts } from "./fields/field-draft.svelte";

export const offersCaption = (doc: PmNode, pos: number) =>
	canSitBeside(doc, pos) && captionable(doc, pos);

export const captionFromSettings = (
	view: EditorView,
	pos: number,
	close: () => void,
) => {
	flushDrafts();
	if (!offersCaption(view.state.doc, pos)) return false;
	close();
	view.focus();
	return addCaption(pos)(view.state, view.dispatch);
};
