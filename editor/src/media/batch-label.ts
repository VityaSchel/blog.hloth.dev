import { mount, unmount } from "svelte";
import type { EditorView } from "prosemirror-view";
import BatchLabel from "./BatchLabel.svelte";
import type { AlbumBlock } from "./batch-outcome";
import { addPlaceholders, removePlaceholder } from "../plugins/upload";

const labels = new WeakMap<Node, ReturnType<typeof mount>>();

export const showBatchLabel = (
	view: EditorView,
	at: number,
	uploads: string[],
	album: AlbumBlock = "carousel",
) => {
	const [id] = addPlaceholders(view, at, [
		{
			dom: () => {
				const element = document.createElement("div");
				element.contentEditable = "false";
				labels.set(
					element,
					mount(BatchLabel, { target: element, props: { uploads, album } }),
				);
				return element;
			},
			destroy: (node) => {
				const label = labels.get(node);
				if (label) void unmount(label);
				labels.delete(node);
			},
		},
	]);
	let shown = true;
	return () => {
		if (shown) removePlaceholder(view, id);
		shown = false;
	};
};
