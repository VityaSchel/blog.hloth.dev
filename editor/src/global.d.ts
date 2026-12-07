export type EditorSnapshot = {
	selection: { type: string; from: number; to: number };
	docSize: number;
	version: number;
	save: string;
	dirty: boolean;
	pendingRenders: number;
	pendingPreviews: number;
	emoji: { pos: number; icon: string } | null;
	hash: string;
	headerPending: number;
};

declare global {
	interface Window {
		__postkit?: {
			view: import("prosemirror-view").EditorView;
			snapshot(): EditorSnapshot;
			dragStats: () => import("./plugins/drag-stats").DragStats | null;
		};
	}
}
