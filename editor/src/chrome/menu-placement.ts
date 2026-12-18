import type { EditorView } from "prosemirror-view";
import { returnFocus } from "./menu-focus";
export { placeMenu, pointAnchor } from "./menu-position";

export const MENU_GAP = 8;

const NO_FLIP = 100_000;

export const pinnedPadding = (side: "top" | "bottom") => ({
	top: MENU_GAP,
	right: MENU_GAP,
	bottom: MENU_GAP,
	left: MENU_GAP,
	[side]: -NO_FLIP,
});

const watched = new WeakSet<Document>();
let blurring = false;

const watchBlur = (root: Document) => {
	if (watched.has(root)) return;
	watched.add(root);
	const blur = () => {
		blurring = true;
		setTimeout(() => (blurring = false));
	};
	root.addEventListener("blur", blur, true);
};

export const refocusEditor = (view: EditorView) => {
	watchBlur(view.dom.ownerDocument);
	return (event: Event) => {
		event.preventDefault();
		if (blurring) returnFocus(view, 0);
		else view.focus();
	};
};

export const holdFocus = (target: HTMLElement, frames = 4) => {
	let frame = 0;
	const keep = (left: number) => {
		const { activeElement, body } = target.ownerDocument;
		if (!activeElement || activeElement === body)
			target.focus({ preventScroll: true });
		if (left > 0) frame = requestAnimationFrame(() => keep(left - 1));
	};
	target.focus({ preventScroll: true });
	frame = requestAnimationFrame(() => keep(frames));
	return () => cancelAnimationFrame(frame);
};
