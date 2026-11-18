import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { focusablesIn } from "../regions/focus-regions";

const NESTED =
	"[role=menu], [role=listbox], [aria-haspopup][aria-expanded=true]";

export const selectTarget = (view: EditorView, pos: number) => {
	const { doc, selection } = view.state;
	const node = doc.nodeAt(pos);
	if (node && NodeSelection.isSelectable(node)) {
		const next = NodeSelection.create(doc, pos);
		if (!selection.eq(next)) view.dispatch(view.state.tr.setSelection(next));
	}
	view.focus();
};

export const isShellEscape = (event: KeyboardEvent, root: HTMLElement) => {
	if (event.key !== "Escape" || event.isComposing || event.defaultPrevented)
		return false;
	const target = event.target instanceof Element ? event.target : null;
	if (!target || target.closest(NESTED)) return false;
	const dialog = target.closest("[role=dialog]");
	return !dialog || dialog === root || !root.contains(dialog);
};

export const isTabExit = (event: KeyboardEvent, root: HTMLElement) => {
	if (event.key !== "Tab" || event.altKey || event.metaKey || event.ctrlKey)
		return false;
	const controls = focusablesIn(root).filter((element) => element !== root);
	const edge = event.shiftKey ? controls[0] : controls.at(-1);
	return Boolean(edge) && root.ownerDocument.activeElement === edge;
};

export const panelKeydown =
	(back: () => boolean, leave: () => void, exit: () => void) =>
	(event: KeyboardEvent) => {
		const root = event.currentTarget as HTMLElement;
		if (isShellEscape(event, root)) {
			event.preventDefault();
			event.stopPropagation();
			if (!back()) leave();
			return;
		}
		if (!isTabExit(event, root)) return;
		event.preventDefault();
		exit();
	};

export const peekKeydown = (exit: () => void) => (event: KeyboardEvent) => {
	if (event.key !== "Escape" || event.isComposing) return;
	event.preventDefault();
	exit();
};
