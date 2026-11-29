import { DOMSerializer, type Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../mdx-doc/attributes";
import { schema } from "../mdx-doc/schema";
import { isBlankItem } from "../media/carousel";
import { SLOT_MARKER } from "./adopt";
import { markItem } from "./gallery-cells";
import type { RenderRequest } from "../api";

let serializer: DOMSerializer | undefined;

const captionHtml = (item: PmNode) => {
	const caption = item.firstChild;
	if (!caption) return undefined;
	serializer ??= DOMSerializer.fromSchema(schema);
	const paragraph = document.createElement("p");
	paragraph.append(serializer.serializeFragment(caption.content));
	return paragraph.outerHTML;
};

export const filledItems = (gallery: PmNode) =>
	gallery.children
		.map((item, index) => ({ item, index }))
		.filter(({ item }) => !isBlankItem(item));

export const itemRequests = (gallery: PmNode): RenderRequest[] =>
	filledItems(gallery).map(({ item }) => ({
		name: String(item.attrs.name),
		attributes: jsxAttributes(item),
		children: captionHtml(item),
	}));

export const galleryRequest = (
	gallery: PmNode,
	items: string[],
): RenderRequest => ({
	name: String(gallery.attrs.name),
	attributes: jsxAttributes(gallery),
	children:
		filledItems(gallery)
			.map(({ index }, at) => markItem(items[at] ?? "", index))
			.join("") + SLOT_MARKER,
});

export const renderSignature = (gallery: PmNode) =>
	JSON.stringify([
		jsxAttributes(gallery),
		filledItems(gallery).map(({ index }) => index),
		itemRequests(gallery),
	]);
