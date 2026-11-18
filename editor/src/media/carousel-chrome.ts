import type { EditorView } from "prosemirror-view";
import {
	carouselAround,
	carouselEnd,
	moveItem,
	selectedItem,
} from "./carousel";
import { ACCEPT, pickFiles } from "./client";
import { queueUploads } from "./queue";

export const addToCarousel = async (
	view: EditorView,
	slug: string,
	inside: number,
) => {
	const files = await pickFiles({ accept: ACCEPT.media, multiple: true });
	const carousel = carouselAround(view.state.doc, inside);
	if (files.length && carousel)
		queueUploads(view, slug, files, carouselEnd(carousel));
};

const MOVES: Record<string, number> = {
	ArrowLeft: -1,
	ArrowUp: -1,
	ArrowRight: 1,
	ArrowDown: 1,
};

export const carouselKeys = (view: EditorView, event: KeyboardEvent) => {
	const item = selectedItem(view.state);
	if (!item) return false;
	const delta = MOVES[event.key];
	if (delta && event.altKey && !event.metaKey && !event.ctrlKey) {
		const tr = moveItem(view.state, item.carousel, item.index, delta);
		if (tr) view.dispatch(tr.scrollIntoView());
		return true;
	}
	return false;
};
