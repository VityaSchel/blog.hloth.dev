import { Plugin, PluginKey } from "prosemirror-state";
import type { PreviewStore } from "./store";
import { addedTargets } from "./targets";

export const autoPreviewsKey = new PluginKey("autoPreviews");

export const autoPreviews = (store: PreviewStore) =>
	new Plugin({
		key: autoPreviewsKey,
		view: () => ({
			update(view, previous) {
				if (view.state.doc === previous.doc) return;
				for (const target of addedTargets(previous.doc, view.state.doc))
					store.request(target);
			},
		}),
	});
