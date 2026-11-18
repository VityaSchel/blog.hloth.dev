import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";

export const SPLIT_OFFER_MS = 8000;

export type SplitOffer = { pos: number; doc: Node; index?: number };

let offer = $state<SplitOffer | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

export const dropSplitOffer = () => {
	clearTimeout(timer);
	offer = null;
};

export const offerSplit = (
	view: { state: EditorState },
	pos: number,
	index?: number,
	ms = SPLIT_OFFER_MS,
) => {
	clearTimeout(timer);
	offer = { pos, doc: view.state.doc, index };
	timer = setTimeout(dropSplitOffer, ms);
};

export const splitOfferAt = (doc: Node, pos: number) =>
	offer && offer.doc === doc && offer.pos === pos ? offer : null;
