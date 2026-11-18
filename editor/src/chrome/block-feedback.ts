import type { EditorView } from "prosemirror-view";

export type BlockFeedback =
	| { kind: "hint"; pos: number }
	| { kind: "deleted"; count: number };

type Listener = (feedback: BlockFeedback) => void;

const listeners = new WeakMap<EditorView, Set<Listener>>();

export const onBlockFeedback = (view: EditorView, listener: Listener) => {
	const set = listeners.get(view) ?? new Set<Listener>();
	listeners.set(view, set);
	set.add(listener);
	return () => {
		set.delete(listener);
	};
};

export const sendBlockFeedback = (
	view: EditorView,
	feedback: BlockFeedback,
) => {
	for (const listener of listeners.get(view) ?? []) listener(feedback);
};
