import { DOMSerializer, type Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../mdx-doc/attributes";
import { schema } from "../mdx-doc/schema";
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

export const itemRequests = (gallery: PmNode): RenderRequest[] => {
	const requests: RenderRequest[] = [];
	gallery.forEach((item) =>
		requests.push({
			name: String(item.attrs.name),
			attributes: jsxAttributes(item),
			children: captionHtml(item),
		}),
	);
	return requests;
};

export const galleryRequest = (
	gallery: PmNode,
	items: string[],
): RenderRequest => ({
	name: String(gallery.attrs.name),
	attributes: jsxAttributes(gallery),
	children: items.join(""),
});

export const renderSignature = (gallery: PmNode) =>
	JSON.stringify([jsxAttributes(gallery), itemRequests(gallery)]);
