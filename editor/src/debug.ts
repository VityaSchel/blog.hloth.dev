import type { EditorView } from "prosemirror-view";
import type { RenderQueue } from "./render/queue";
import type { PreviewStore } from "./previews/store";
import type { createSaveLog } from "./save/log.svelte";
import { emojiTargetKey } from "./plugins/click";
import { docHash } from "./mdx-doc/hash";
import { latestDragStats } from "./plugins/drag-stats";

export const exposeDebug = (
	view: EditorView,
	queue: RenderQueue,
	previews: PreviewStore,
	log: ReturnType<typeof createSaveLog>,
	headerPending: () => number,
	version: () => number,
) => {
	window.__postkit = {
		view,
		dragStats: latestDragStats,
		snapshot: () => {
			const { selection, doc } = view.state;
			const { type } = selection.toJSON() as { type: string };
			return {
				selection: { type, from: selection.from, to: selection.to },
				docSize: doc.content.size,
				version: version(),
				save: log.state.value,
				dirty: log.state.dirty,
				pendingRenders: queue.pending(),
				pendingPreviews: previews.pending(),
				emoji: emojiTargetKey.getState(view.state) ?? null,
				hash: docHash(doc),
				headerPending: headerPending(),
			};
		},
	};
};
