import { closeHistory } from "prosemirror-history";
import {
	NodeSelection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import { isInlineImage, schema } from "../mdx-doc/schema";
import { UPLOAD_META } from "../save/transport";
import type { UploadSuccess } from "./protocol";

const fileUrl = (result: Pick<UploadSuccess, "files">) =>
	`./${result.files[0]}`;

const marksAt = (state: EditorState, at: number) =>
	state.doc
		.resolve(at)
		.marks()
		.filter(
			(mark) =>
				mark.type !== schema.marks.code && mark.type !== schema.marks.glyph,
		);

type Landed = Pick<UploadSuccess, "files">;
export type Landing = (
	state: EditorState,
	end: number,
	result: Landed,
) => Transaction | null;

export const landInlineImage: Landing = (state, end, result) => {
	const $end = state.doc.resolve(end);
	const type = schema.nodes.inlineImage;
	if (!$end.parent.canReplaceWith($end.index(), $end.index(), type))
		return null;
	const node = type.create({ url: fileUrl(result) }, null, marksAt(state, end));
	const waiting = state.selection.empty && state.selection.from === end;
	const tr = closeHistory(state.tr.insert(end, node));
	if (waiting) tr.setSelection(NodeSelection.create(tr.doc, end));
	return tr.setMeta(UPLOAD_META, result.files[0]);
};

export const landReplacement: Landing = (state, end, result) => {
	const image = state.doc.resolve(end).nodeBefore;
	if (!image || !isInlineImage(image)) return null;
	const pos = end - image.nodeSize;
	const tr = closeHistory(state.tr).setNodeMarkup(pos, undefined, {
		...image.attrs,
		url: fileUrl(result),
	});
	const { selection } = state;
	if (selection instanceof NodeSelection && selection.from === pos)
		tr.setSelection(NodeSelection.create(tr.doc, pos));
	return tr.setMeta(UPLOAD_META, result.files[0]);
};
