import type { Node as PmNode } from "prosemirror-model";
import { jsxAttributes } from "../mdx-doc/attributes";
import { isBlankItem } from "../media/carousel";
import { SLOT_MARKER } from "./adopt";
import { markItem } from "./gallery-cells";
import {
	atomKey,
	captionAtoms,
	captionHtml,
	type CaptionAtoms,
} from "./gallery-caption";
import type { RenderOutcome, RenderRequest } from "../api";

type Ask = (request: RenderRequest) => Promise<RenderOutcome>;

export const filledItems = (gallery: PmNode) =>
	gallery.children
		.map((item, index) => ({ item, index }))
		.filter(({ item }) => !isBlankItem(item));

export const itemRequests = (
	gallery: PmNode,
	atoms?: CaptionAtoms,
): RenderRequest[] =>
	filledItems(gallery).map(({ item }) => ({
		name: String(item.attrs.name),
		attributes: jsxAttributes(item),
		children: captionHtml(item, atoms),
	}));

const atomRequests = (gallery: PmNode) =>
	captionAtoms(filledItems(gallery).map(({ item }) => item));

const askAll = async (requests: RenderRequest[], ask: Ask, gate?: Ask) => {
	const [lead, ...rest] = requests;
	if (!lead) return [];
	const head = gate ? await gate(lead) : ask(lead);
	return Promise.all([head, ...rest.map(ask)]);
};

export const renderItems = async (gallery: PmNode, ask: Ask, gate?: Ask) => {
	const atoms = atomRequests(gallery);
	const shown = await askAll(atoms, ask, gate);
	const outcomes = new Map(
		atoms.map((request, at) => [atomKey(request), shown[at]]),
	);
	return askAll(
		itemRequests(gallery, outcomes),
		ask,
		atoms.length ? undefined : gate,
	);
};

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
		atomRequests(gallery),
	]);
