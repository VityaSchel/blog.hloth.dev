import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { blockDropPoint } from "./insert";
import { componentNodeName, schema } from "./mdx-doc/schema";
import type { SettleTarget } from "./media/batch-outcome";
import { queueUploads } from "./media/queue";
import { albumAround, albumAt, albumEnd } from "./media/carousel";
import { hostAssetUploads } from "./media/replace";
import { carouselDrag } from "./media/carousel-drag";
import { naturalOrder } from "./media/client";
import { cancelOrphanJobs } from "./media/uploads.svelte";
import { dropsIntoFootnotes } from "./plugins/drop-guard";

const filesFrom = (transfer: DataTransfer | null): File[] =>
	transfer ? naturalOrder(transfer.files) : [];

const probe = schema.nodes[componentNodeName("Image")].create({
	name: "Image",
});

const landingPoint = (view: EditorView, at: number, inside = -1) => {
	const { doc } = view.state;
	const carousel =
		albumAround(doc, at) ?? (inside >= 0 ? albumAt(doc, inside) : null);
	if (carousel) return albumEnd(carousel);
	return blockDropPoint(doc, at, probe);
};

export const ingestFiles = (
	view: EditorView,
	slug: string,
	files: File[],
	position: number,
	target?: SettleTarget,
) => queueUploads(view, slug, files, position, target);

export const mediaDrop = (slug: string) =>
	new Plugin({
		view: (view) => {
			cancelOrphanJobs();
			const stopHosting = hostAssetUploads(view, slug);
			const stopDragging = carouselDrag(view);
			return {
				destroy: () => {
					stopHosting();
					stopDragging();
				},
			};
		},
		props: {
			handleDOMEvents: {
				drop(view, event) {
					const files = filesFrom(event.dataTransfer);
					if (!files.length || view.dragging) return false;
					event.preventDefault();
					if (dropsIntoFootnotes(view, event)) return true;
					const hit = view.posAtCoords({
						left: event.clientX,
						top: event.clientY,
					});
					const at = hit?.pos ?? view.state.selection.from;
					ingestFiles(view, slug, files, landingPoint(view, at, hit?.inside));
					return true;
				},
			},
			handlePaste(view, event) {
				const files = filesFrom(event.clipboardData);
				if (!files.length) return false;
				event.preventDefault();
				ingestFiles(
					view,
					slug,
					files,
					landingPoint(view, view.state.selection.from),
				);
				return true;
			},
		},
	});
