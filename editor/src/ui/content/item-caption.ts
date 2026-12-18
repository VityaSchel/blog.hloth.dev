import { Fragment, type Node as PmNode } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { captionInline, captionText } from "../../mdx-doc/caption-markdown";
import { keepSoftBreaks } from "../../mdx-doc/soft-breaks";
import { smartBlock } from "../../mdx-doc/glyphs";
import { schema } from "../../mdx-doc/schema";
import { opensItemCaption } from "../../plugins/carousel-item-guard";
import type { HistoryHost } from "../inspector/fields/field-draft.svelte";
import { itemFollower } from "./carousel-list";

export const ITEM_CAPTION_FIELD = "postkit-field-item-caption";

const captionOf = (doc: PmNode, pos: number) => doc.nodeAt(pos)?.firstChild;

const sameContent = (paragraph: PmNode | null | undefined, content: Fragment) =>
	(paragraph?.content ?? Fragment.empty).eq(content);

export const captionParagraph = (value: string, previous?: PmNode | null) => {
	const nodes = keepSoftBreaks(previous, captionInline(value));
	return nodes.length
		? smartBlock(schema.nodes.paragraph.create(null, nodes))
		: null;
};

export const captionChange = (
	state: EditorState,
	pos: number,
	value: string,
) => {
	const item = state.doc.nodeAt(pos);
	if (!item) return null;
	const current = item.firstChild;
	const next = captionParagraph(value, current);
	if (sameContent(current, next?.content ?? Fragment.empty)) return null;
	const tr = state.tr.replaceWith(
		pos + 1,
		pos + item.nodeSize - 1,
		next ?? Fragment.empty,
	);
	return opensItemCaption(tr);
};

export const itemCaption = (view: HistoryHost, pos: number, index: number) => {
	const follow = itemFollower(() => view.state.doc, pos, index);
	let typed: { value: string; content: Fragment } | null = null;
	const read = () => {
		const paragraph = captionOf(view.state.doc, pos);
		return typed && sameContent(paragraph, typed.content)
			? { value: typed.value, code: false }
			: captionText(paragraph);
	};
	const commit = (value: string, host: HistoryHost = view) => {
		if (!follow()) return false;
		const tr = captionChange(host.state, pos, value);
		if (tr) host.dispatch(tr);
		const paragraph = captionOf(host.state.doc, pos);
		typed = { value, content: paragraph?.content ?? Fragment.empty };
		return true;
	};
	return { follow, read, commit };
};
