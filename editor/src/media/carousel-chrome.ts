import type { EditorView } from "prosemirror-view";
import { carouselAround, carouselEnd } from "./carousel";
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
