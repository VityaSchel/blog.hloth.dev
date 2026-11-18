import type { EditorView } from "prosemirror-view";
import { isInFootnotes } from "../footnotes";

export const dropsIntoFootnotes = (view: EditorView, event: DragEvent) => {
	const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
	return at !== null && isInFootnotes(view.state.doc, at.pos);
};

const OWN_PANELS = "[data-postkit-inspector]";

export const installDropGuard = (root: HTMLElement) => {
	const outside = ({ target }: DragEvent) => {
		if (!(target instanceof Node)) return true;
		if (root.contains(target)) return false;
		const element = target instanceof Element ? target : target.parentElement;
		return !element?.closest(OWN_PANELS);
	};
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
