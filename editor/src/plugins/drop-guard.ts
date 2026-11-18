import type { EditorView } from "prosemirror-view";
import { isInFootnotes } from "../footnotes";

export const dropsIntoFootnotes = (view: EditorView, event: DragEvent) => {
	const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
	return at !== null && isInFootnotes(view.state.doc, at.pos);
};

export const installDropGuard = (root: HTMLElement) => {
	const outside = (event: DragEvent) =>
		!(event.target instanceof Node && root.contains(event.target));
	const dragover = (event: DragEvent) => {
		if (!outside(event)) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
	};
	const drop = (event: DragEvent) => {
		if (outside(event)) event.preventDefault();
	};
	window.addEventListener("dragover", dragover);
	window.addEventListener("drop", drop);
	return () => {
		window.removeEventListener("dragover", dragover);
		window.removeEventListener("drop", drop);
	};
};
