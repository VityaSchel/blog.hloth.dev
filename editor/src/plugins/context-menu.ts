import type { EditorView } from "prosemirror-view";
import { contextTarget, type ContextHit } from "../chrome/context-target";
import { pressedComponent } from "./component-lock";

import type { ContextOpen } from "./chrome-key";

export type { ContextOpen };

const TABLE_GRIP = "[data-axis][data-popover-trigger]";
const GRIP = "[data-postkit-handle]";
const MEDIA = "video, audio";

const inEditor = (view: EditorView, target: Element) =>
	view.dom.contains(target) ||
	Boolean(target.closest(".postkit-chrome")) ||
	Boolean(target.closest(GRIP));

const hitOf = (
	view: EditorView,
	target: Element,
	event: MouseEvent,
): ContextHit => {
	const handle = target.closest(GRIP)?.getAttribute("data-postkit-handle");
	const grip = handle == null ? null : Number(handle);
	const table = Boolean(target.closest(TABLE_GRIP));
	const none = { grip, table, inside: null, component: null };
	if (grip !== null || table || !view.dom.contains(target)) return none;
	if (target.closest("a[href]")) return none;
	const component = target.closest(MEDIA)
		? null
		: pressedComponent(view, event);
	const found = view.posAtCoords({ left: event.clientX, top: event.clientY });
	const inside = found ? (found.inside >= 0 ? found.inside : found.pos) : null;
	return { grip, table, inside, component };
};

export const contextMenu = (
	view: EditorView,
	open: (request: ContextOpen) => void,
) => {
	const root = view.dom.ownerDocument;
	const oncontextmenu = (event: MouseEvent) => {
		const target = event.target instanceof Element ? event.target : null;
		if (!target || event.defaultPrevented || !inEditor(view, target)) return;
		const decision = contextTarget(view.state, hitOf(view, target, event));
		if (decision.kind === "native") return;
		event.preventDefault();
		if (decision.kind === "table") {
			target.closest<HTMLElement>(TABLE_GRIP)?.click();
			return;
		}
		open({ pos: decision.pos, x: event.clientX, y: event.clientY });
	};
	root.addEventListener("contextmenu", oncontextmenu, true);
	return {
		destroy: () => root.removeEventListener("contextmenu", oncontextmenu, true),
	};
};
