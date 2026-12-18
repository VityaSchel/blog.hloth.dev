import { Fragment, Slice, type Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { schema } from "../mdx-doc/schema";
import { isBlockSelection, selectedBlocks } from "./block-selection";
import { sendBlockFeedback } from "../chrome/block-feedback";

export const MDX_TYPE = "text/x-mdx";
export const BLOCKS_TYPE = "application/x-postkit-blocks";

type Mdx = typeof import("./block-selection-mdx");

let mdx: Mdx | null = null;

export const loadMdx = () =>
	import("./block-selection-mdx")
		.then((module) => (mdx = module))
		.catch(() => null);

const portable = (nodes: PmNode[], parent: PmNode) =>
	parent.type === schema.nodes.list
		? [parent.copy(Fragment.from(nodes))]
		: nodes;

export const blocksText = (nodes: PmNode[]) =>
	nodes
		.map((node) => node.textBetween(0, node.content.size, "\n\n", "\n"))
		.join("\n\n");

const writeClipboard = (view: EditorView, event: ClipboardEvent) => {
	const { selection } = view.state;
	const data = event.clipboardData;
	if (!isBlockSelection(selection) || !data) return false;
	const nodes = selection.blocks.map(({ node }) => node);
	const blocks = portable(nodes, selection.$from.parent);
	const { dom } = view.serializeForClipboard(selection.content());
	data.clearData();
	data.setData("text/html", dom.innerHTML);
	data.setData("text/plain", blocksText(nodes));
	data.setData(
		BLOCKS_TYPE,
		JSON.stringify(blocks.map((node) => node.toJSON())),
	);
	if (mdx) data.setData(MDX_TYPE, mdx.blocksMdx(blocks));
	event.preventDefault();
	return true;
};

export const copyBlocks = (view: EditorView, event: Event) =>
	writeClipboard(view, event as ClipboardEvent);

export const cutBlocks = (view: EditorView, event: Event) => {
	if (!writeClipboard(view, event as ClipboardEvent)) return false;
	const count = selectedBlocks(view.state.selection).length;
	view.dispatch(
		view.state.tr.deleteSelection().scrollIntoView().setMeta("uiEvent", "cut"),
	);
	if (count) sendBlockFeedback(view, { kind: "deleted", count });
	return true;
};

const fromJson = (text: string) => {
	try {
		const content = Fragment.fromJSON(schema, JSON.parse(text));
		return content.size ? content : null;
	} catch {
		return null;
	}
};

export const clipboardBlocks = (data: DataTransfer | null) => {
	const json = data?.getData(BLOCKS_TYPE);
	if (json) return fromJson(json);
	const source = data?.getData(MDX_TYPE);
	return source && mdx ? mdx.mdxBlocks(source) : null;
};

export const pasteBlocks = (view: EditorView, event: ClipboardEvent) => {
	const blocks = clipboardBlocks(event.clipboardData);
	if (!blocks) return false;
	const slice = new Slice(blocks, 0, 0);
	const { tr, selection } = view.state;
	const { $from } = selection;
	if (selection.empty && $from.parent.isTextblock && !$from.parent.childCount)
		tr.replaceRange($from.before(), $from.after(), slice);
	else tr.replaceSelection(slice);
	view.dispatch(tr.scrollIntoView().setMeta("uiEvent", "paste"));
	return true;
};
