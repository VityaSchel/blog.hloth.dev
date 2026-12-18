import type { EditorView } from "prosemirror-view";
import { matchesEntry, runEntry } from "./commands/run";

const HISTORY = ["history.undo", "history.redo"];

const unfocused = (view: EditorView, target: EventTarget | null) => {
	const { body, documentElement } = view.dom.ownerDocument;
	return target === body || target === documentElement;
};

export const strayUndo = (view: EditorView, event: KeyboardEvent) => {
	if (event.defaultPrevented || event.isComposing) return false;
	if (!unfocused(view, event.target)) return false;
	const id = HISTORY.find((entry) => matchesEntry(event, entry));
	if (!id || !runEntry(id, view)) return false;
	event.preventDefault();
	view.focus();
	return true;
};

export const installStrayUndo = (view: EditorView) => {
	const onkeydown = (event: KeyboardEvent) => void strayUndo(view, event);
	window.addEventListener("keydown", onkeydown);
	return () => window.removeEventListener("keydown", onkeydown);
};
