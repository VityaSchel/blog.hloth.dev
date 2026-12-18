import type { NodeViewConstructor } from "prosemirror-view";
import { ContainerView } from "./container";
import { GalleryView } from "./gallery";
import { GalleryItemView, inGallery } from "./gallery-item";
import { CodeBlockView } from "./code.svelte";
import { InlineComponentView } from "./inline";
import { InlineImageView } from "./inline-image";
import { OpaqueView } from "./opaque";
import { FootnoteReferenceView, FootnotesView } from "./footnotes";
import { TableView } from "./table";
import type { RenderQueue } from "../render/queue";
import type { PreviewStore } from "../previews/store";
import { componentNames, schema } from "../mdx-doc/schema";

export const nodeViews = (
	queue: RenderQueue,
	previews?: PreviewStore,
): Record<string, NodeViewConstructor> => {
	const block: NodeViewConstructor = (node, view, getPos) =>
		inGallery(view, getPos)
			? new GalleryItemView(node, view, getPos)
			: new ContainerView(node, view, getPos, queue, previews);
	const inline: NodeViewConstructor = (node) =>
		new InlineComponentView(node, queue);
	const views: Record<string, NodeViewConstructor> = {
		jsxBlock: block,
		jsxInline: inline,
		codeBlock: (node, view, getPos, decorations) =>
			new CodeBlockView(node, view, getPos, decorations),
		unknownBlock: (node, view, getPos) => new OpaqueView(node, view, getPos),
		footnotes: (node, view) => new FootnotesView(node, view),
		footnoteReference: (node, view) => new FootnoteReferenceView(node, view),
		inlineImage: (node) => new InlineImageView(node, queue),
		table: (node) => new TableView(node),
	};
	for (const name of componentNames.keys())
		views[name] = schema.nodes[name].isInline ? inline : block;
	views.gallery = (node, view, getPos) =>
		new GalleryView(node, view, getPos, queue);
	return views;
};

export { markViews } from "./mark";
