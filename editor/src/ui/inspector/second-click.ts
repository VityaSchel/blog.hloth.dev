import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { hasSettings, specForNode } from "../../mdx-doc/schema";
import { requestChrome } from "../../plugins/chrome";
import { trackPresses } from "./press-guard";

const PASS =
	"button, input, textarea, select, a[href], [data-postkit-slot], [contenteditable=true], .postkit-component, .postkit-component-inline";

const plain = (event: PointerEvent) =>
	event.button === 0 &&
	!event.shiftKey &&
	!event.metaKey &&
	!event.ctrlKey &&
	!event.altKey;

export const secondClickOn = (view: EditorView, event: PointerEvent) => {
	const { selection } = view.state;
	if (!plain(event) || !(selection instanceof NodeSelection)) return null;
	if (!hasSettings(specForNode(selection.node.type.name))) return null;
	const dom = view.nodeDOM(selection.from);
	const target = event.target;
	if (!(dom instanceof Element) || !(target instanceof Element)) return null;
	if (!dom.contains(target)) return null;
	const pass = target.closest(PASS);
	return pass && pass !== dom && dom.contains(pass) ? null : selection;
};

export const installSecondClick = (view: EditorView) => {
	const onpointerdown = (event: PointerEvent) => {
		const selection = secondClickOn(view, event);
		if (!selection) return;
		requestAnimationFrame(() => {
			if (view.state.selection.eq(selection)) requestChrome(view, "inspect");
		});
	};
	const stopTracking = trackPresses(view.dom.ownerDocument);
	view.dom.addEventListener("pointerdown", onpointerdown, true);
	return () => {
		stopTracking();
		view.dom.removeEventListener("pointerdown", onpointerdown, true);
	};
};
