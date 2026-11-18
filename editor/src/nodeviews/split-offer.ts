import {
	NodeSelection,
	PluginKey,
	type EditorState,
	type PluginSpec,
	type Transaction,
} from "prosemirror-state";
import { ReplaceStep } from "prosemirror-transform";
import { UPLOAD_META } from "../save/transport";
import { ADOPT_META } from "../save/adopt";
import { CAROUSEL } from "../media/carousel";
import type { EditorView } from "prosemirror-view";

export const TYPING_QUIET_MS = 1500;

type OfferState = {
	edited: number;
	pos: number | null;
	until: number;
	fresh: boolean;
};

export const SPLIT_OFFER_MS = 8000;

export const splitOfferKey = new PluginKey<OfferState>("postkit-split-offer");

const authored = (tr: Transaction) =>
	tr.docChanged &&
	!tr.getMeta(UPLOAD_META) &&
	!tr.getMeta(ADOPT_META) &&
	!tr.getMeta("appendedTransaction") &&
	tr.getMeta("addToHistory") !== false;

export const createdCarousel = (tr: Transaction): number | null => {
	if (!tr.docChanged || typeof tr.getMeta(UPLOAD_META) !== "string")
		return null;
	for (const [index, step] of tr.steps.entries()) {
		if (!(step instanceof ReplaceStep)) continue;
		const node = step.slice.content.firstChild;
		if (node?.type.name !== CAROUSEL || node.childCount < 2) continue;
		if (tr.docs[index].nodeAt(step.from)?.type.name === CAROUSEL) continue;
		const at = tr.mapping.slice(index + 1).map(step.from, 1);
		if (tr.doc.nodeAt(at)?.type.name === CAROUSEL) return at;
	}
	return null;
};

const offeredIn = (trs: readonly Transaction[]) => {
	for (const tr of trs) {
		const at = createdCarousel(tr);
		if (at !== null) return at;
	}
	return null;
};

type Offer = (view: EditorView, at: number, ms: number) => void;

const showOffer: Offer = (view, at, ms) =>
	void import("../ui/inspector/split-offer.svelte").then(({ offerSplit }) =>
		offerSplit(view, at, undefined, ms),
	);

const next = (tr: Transaction, value: OfferState, at: number): OfferState => {
	const asked = tr.getMeta(splitOfferKey) as number | undefined;
	if (asked !== undefined)
		return { ...value, pos: asked, until: at + SPLIT_OFFER_MS, fresh: true };
	if (value.pos === null || at >= value.until || authored(tr))
		return { ...value, pos: null, fresh: false };
	if (!tr.docChanged) return { ...value, fresh: false };
	return { ...value, pos: tr.mapping.map(value.pos), fresh: true };
};

export const splitOfferSpec = (
	now: () => number = Date.now,
	offer: Offer = showOffer,
): PluginSpec<OfferState> => ({
	key: splitOfferKey,
	state: {
		init: () => ({ edited: 0, pos: null, until: 0, fresh: false }),
		apply: (tr, value) => {
			const at = now();
			return {
				...next(tr, value, at),
				edited: authored(tr) ? at : value.edited,
			};
		},
	},
	appendTransaction: (trs, _before, state: EditorState) => {
		const at = offeredIn(trs);
		const quiet = now() - (splitOfferKey.getState(state)?.edited ?? 0);
		if (at === null || quiet < TYPING_QUIET_MS) return null;
		return state.tr
			.setSelection(NodeSelection.create(state.doc, at))
			.setMeta(splitOfferKey, at);
	},
	view: () => ({
		update: (view) => {
			const value = splitOfferKey.getState(view.state);
			if (value?.fresh && value.pos !== null)
				offer(view, value.pos, value.until - now());
		},
	}),
});
