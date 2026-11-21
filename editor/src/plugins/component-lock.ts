import { NodeSelection, Plugin, TextSelection } from "prosemirror-state";
import type { EditorState, Selection } from "prosemirror-state";
import type { Mark, Node as PmNode } from "prosemirror-model";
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

const INLINE_ROOT = ".postkit-component-inline";
const ROOTS = `.postkit-component, ${INLINE_ROOT}`;
const LOCKED = '[contenteditable="false"]';
const SLOT = "[data-postkit-slot]";
const INLINE_SLOT = "[data-postkit-inline-slot]";
const BARE_SLOT = `.postkit-component${SLOT}`;

export type Range = { from: number; to: number };

export const isComponentMark = (mark: Mark) =>
	mark.type.name === "jsx" && /^[A-Z]/.test(String(mark.attrs.name));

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

export const componentMarkRange = (
	doc: PmNode,
	pos: number,
	name?: string,
): Range | null => {
	const $pos = doc.resolve(pos);
	if (!$pos.parent.isTextblock) return null;
	const start = $pos.start();
	const spans: (Range & { mark: Mark | undefined })[] = [];
	$pos.parent.forEach((child, offset) =>
		spans.push({
			from: start + offset,
			to: start + offset + child.nodeSize,
			mark: child.marks.find(
				(mark) => isComponentMark(mark) && (!name || mark.attrs.name === name),
			),
		}),
	);
	let first = spans.findIndex((span) => span.to > pos && span.mark);
	const mark = spans[first]?.mark;
	if (!mark) return null;
	let last = first;
	while (first > 0 && spans[first - 1].mark?.eq(mark)) first -= 1;
	while (last + 1 < spans.length && spans[last + 1].mark?.eq(mark)) last += 1;
	return { from: spans[first].from, to: spans[last].to };
};

export const markedTextblock = (
	doc: PmNode,
	node: PmNode,
	start: number,
): Range | null => {
	if (!node.isTextblock || node.content.size === 0) return null;
	const range = componentMarkRange(doc, start);
	return range?.from === start && range.to === start + node.content.size
		? range
		: null;
};

export const wholeComponentRange = (state: EditorState): Range | null => {
	const { selection } = state;
	if (selection.empty || selection instanceof NodeSelection) return null;
	const range = componentMarkRange(state.doc, selection.from);
	return range && range.from === selection.from && range.to === selection.to
		? range
		: null;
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
					if (shiftExtends(view, event, nodeSelection(view, root)?.from))
						return true;
					claimPress(event);
					return selectLockedComponent(view, root);
				},
			},
		},
	});
