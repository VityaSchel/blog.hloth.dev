import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { requestChrome } from "./chrome";
import { within } from "../chrome/geometry";
import { shiftExtends } from "./block-selection-extend";
import {
	placeholderKeydown,
	placeholderMousedown,
} from "../nodeviews/placeholder";
import { seamRoot } from "../nodeviews/seam-click";
import { claimPress } from "../nodeviews/claim-press";
import { holdContextPress } from "../nodeviews/context-press";
import { componentMarkRange } from "./component-marks";

const INLINE_ROOT = ".postkit-component-inline";
const ROOTS = `.postkit-component, ${INLINE_ROOT}`;
const LOCKED = '[contenteditable="false"]';
const SLOT = "[data-postkit-slot]";
const INLINE_SLOT = "[data-postkit-inline-slot]";
const BARE_SLOT = `.postkit-component${SLOT}`;

export const lockedChromeRoot = (target: EventTarget | null) => {
	if (!(target instanceof Element)) return null;
	const root = target.closest(ROOTS);
	const locked = target.closest(LOCKED);
	if (!root || !locked || locked === root || !root.contains(locked))
		return null;
	return slotOf(root)?.contains(locked) ? null : root;
};

const elementOf = (target: EventTarget | null) =>
	target instanceof Element
		? target
		: target instanceof Node
			? target.parentElement
			: null;

export const inInlineSlot = (view: EditorView, target: EventTarget | null) => {
	const slot = elementOf(target)?.closest(INLINE_SLOT);
	return !!slot && view.dom.contains(slot);
};

const strayChromeRoot = (target: EventTarget | null) => {
	const element = elementOf(target);
	const root = element?.closest(ROOTS);
	if (!element || !root) return null;
	const slot = element.closest(root.matches(INLINE_ROOT) ? INLINE_SLOT : SLOT);
	return slot && root.contains(slot) ? null : root;
};

export const slotOf = (root: Element) => {
	const inline = root.matches(INLINE_ROOT);
	if (!inline && root.matches(SLOT)) return root;
	const owner = inline ? INLINE_ROOT : ".postkit-component";
	return (
		Array.from(root.querySelectorAll(inline ? INLINE_SLOT : SLOT)).find(
			(slot) => slot.parentElement?.closest(owner) === root,
		) ?? null
	);
};

const inSlot = (root: Element, slot: Element, x: number, y: number) =>
	(slot === root ? Array.from(slot.children) : [slot]).some((part) =>
		within(part.getBoundingClientRect(), x, y),
	);

const rootAtPoint = (view: EditorView, x: number, y: number) => {
	const root = Array.from(view.dom.querySelectorAll(ROOTS)).findLast(
		(element) => within(element.getBoundingClientRect(), x, y),
	);
	const slot = root && slotOf(root);
	if (!root || (slot && inSlot(root, slot, x, y))) return null;
	return root;
};

const chromeRoot = (view: EditorView, event: MouseEvent) => {
	const { target } = event;
	if (target === view.dom || elementOf(target)?.matches(BARE_SLOT))
		return rootAtPoint(view, event.clientX, event.clientY);
	return lockedChromeRoot(target) ?? strayChromeRoot(target);
};

const clamp = (state: EditorState, pos: number) =>
	Math.max(0, Math.min(pos, state.doc.content.size));

const nodeSelection = (view: EditorView, root: Element): Selection | null => {
	const { doc } = view.state;
	const $pos = doc.resolve(clamp(view.state, view.posAtDOM(root, 0)));
	for (let depth = $pos.depth; depth > 0; depth -= 1) {
		const at = $pos.before(depth);
		if (
			view.nodeDOM(at) === root &&
			NodeSelection.isSelectable($pos.node(depth))
		)
			return NodeSelection.create(doc, at);
	}
	const leaf = doc.nodeAt($pos.pos);
	return leaf &&
		view.nodeDOM($pos.pos) === root &&
		NodeSelection.isSelectable(leaf)
		? NodeSelection.create(doc, $pos.pos)
		: null;
};

const markSelection = (view: EditorView, root: Element, name: string) => {
	const pos = clamp(view.state, view.posAtDOM(root, 0));
	const range = componentMarkRange(view.state.doc, pos, name);
	return range && TextSelection.create(view.state.doc, range.from, range.to);
};

const selectLockedComponent = (view: EditorView, root: Element) => {
	const name = root.getAttribute("data-component") ?? "";
	const selection =
		nodeSelection(view, root) ?? markSelection(view, root, name);
	if (!selection) return false;
	view.focus();
	if (view.state.selection.eq(selection)) return requestChrome(view, "reveal");
	view.dom.ownerDocument.getSelection()?.removeAllRanges();
	view.dispatch(view.state.tr.setSelection(selection));
	return true;
};

export const pressedComponent = (view: EditorView, event: MouseEvent) => {
	const root = chromeRoot(view, event);
	const pos = root ? (nodeSelection(view, root)?.from ?? null) : null;
	return pos !== null && view.state.doc.nodeAt(pos)?.isBlock ? pos : null;
};

export const componentLock = () =>
	new Plugin({
		props: {
			handleDOMEvents: {
				beforeinput: (view, event) => {
					const selection = view.dom.ownerDocument.getSelection();
					const root = strayChromeRoot(selection?.anchorNode ?? null);
					if (!root) return false;
					event.preventDefault();
					selectLockedComponent(view, root);
					return true;
				},
				keydown: placeholderKeydown,
				mousedown: (view, event) => {
					if (placeholderMousedown(view, event)) return true;
					const root = chromeRoot(view, event) ?? seamRoot(view, event);
					if (!root) return false;
					if (holdContextPress(event)) return true;
					if (shiftExtends(view, event, nodeSelection(view, root)?.from))
						return true;
					claimPress(event);
					return selectLockedComponent(view, root);
				},
			},
		},
	});
