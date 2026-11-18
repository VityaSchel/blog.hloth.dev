import {
	Selection,
	TextSelection,
	type Command,
	type EditorState,
} from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { matchesEntry, runKeyIn } from "../commands/run";
import { cardActionsOf, cardFocusTarget, SLOT } from "../media/card-actions";
import { uploadKey } from "./upload";

export type Direction = 1 | -1;
export type CardSlot = { element: HTMLElement; pos: number };

export const LEAVE = "upload.leave";

const MODAL = "[aria-modal=true]:not([data-focus-region]), [role=menu]";

const entered = new WeakMap<Element, Direction>();

export const edgesOf = ($pos: ResolvedPos, direction: Direction) => {
	const edges: number[] = [];
	for (let depth = $pos.depth; depth > 0; depth--) {
		edges.push(direction > 0 ? $pos.after(depth) : $pos.before(depth));
		const index = $pos.index(depth - 1);
		const last = $pos.node(depth - 1).childCount - 1;
		if (index !== (direction > 0 ? last : 0)) break;
	}
	return edges;
};

export const pickSlot = <Slot extends { pos: number }>(
	slots: Slot[],
	edges: number[],
	direction: Direction,
) => {
	const near = slots.filter(({ pos }) => edges.includes(pos));
	if (!near.length) return undefined;
	const positions = near.map(({ pos }) => pos);
	const target =
		direction > 0 ? Math.min(...positions) : Math.max(...positions);
	const at = near.filter(({ pos }) => pos === target);
	return direction > 0 ? at[0] : at.at(-1);
};

export const caretBeside = (doc: PmNode, pos: number, side: Direction) => {
	const $pos = doc.resolve(Math.min(pos, doc.content.size));
	return (
		Selection.findFrom($pos, side, true) ??
		Selection.findFrom($pos, -side, true) ??
		Selection.near($pos, side)
	);
};

const hasCards = (state: EditorState) =>
	Boolean(uploadKey.getState(state)?.find().length);

export const cardSlots = (view: EditorView): CardSlot[] => {
	const found = uploadKey.getState(view.state)?.find() ?? [];
	const where = new Map(
		found.map(({ from, spec }) => [String((spec as { id: number }).id), from]),
	);
	return [
		...view.dom.querySelectorAll<HTMLElement>(`${SLOT}[data-placeholder]`),
	].flatMap((element) => {
		const pos = where.get(element.dataset.placeholder ?? "");
		return pos === undefined ? [] : [{ element, pos }];
	});
};

const focusSlot = (slot: CardSlot, from: Direction) => {
	const target = cardFocusTarget(slot.element);
	if (!target) return false;
	entered.set(slot.element, from);
	target.focus({ preventScroll: true });
	target.scrollIntoView({ block: "nearest", inline: "nearest" });
	return true;
};

const focusedSlot = (view: EditorView) => {
	const slot = view.dom.ownerDocument.activeElement?.closest<HTMLElement>(SLOT);
	if (!slot || !view.dom.contains(slot)) return undefined;
	return cardSlots(view).find(({ element }) => element === slot);
};

const returnCaret = (view: EditorView, slot: CardSlot, side: Direction) => {
	const { state } = view;
	const selection = caretBeside(state.doc, slot.pos, side);
	view.dispatch(state.tr.setSelection(selection).scrollIntoView());
	view.focus();
};

export const enterCard =
	(direction: Direction): Command =>
	(state, _dispatch, view) => {
		if (!view || !hasCards(state)) return false;
		const { selection } = state;
		if (!(selection instanceof TextSelection) || !selection.empty) return false;
		if (!view.endOfTextblock(direction > 0 ? "down" : "up")) return false;
		const edges = edgesOf(selection.$head, direction);
		const slot = pickSlot(cardSlots(view), edges, direction);
		return Boolean(slot && focusSlot(slot, direction > 0 ? -1 : 1));
	};

export const leaveCard =
	(direction: Direction | 0): Command =>
	(_state, dispatch, view) => {
		const slot = view && focusedSlot(view);
		if (!view || !slot) return false;
		if (!dispatch) return true;
		if (direction !== 0) {
			const slots = cardSlots(view);
			const index = slots.findIndex(({ element }) => element === slot.element);
			const next = slots[index + direction];
			const from = entered.get(slot.element) ?? -1;
			if (next?.pos === slot.pos && focusSlot(next, from)) return true;
		}
		returnCaret(
			view,
			slot,
			direction === 0 ? (entered.get(slot.element) ?? -1) : direction,
		);
		return true;
	};

export const removeCard: Command = (_state, dispatch, view) => {
	const slot = view && focusedSlot(view);
	const actions = slot && cardActionsOf(slot.element);
	if (!view || !slot || !actions) return false;
	if (!dispatch) return true;
	const side = entered.get(slot.element) ?? -1;
	if (!actions.remove()) return false;
	returnCaret(view, slot, side);
	return true;
};

export const retryCard: Command = (_state, dispatch, view) => {
	const slot = view && focusedSlot(view);
	const actions = slot && cardActionsOf(slot.element);
	if (!slot || !actions) return false;
	return dispatch ? actions.retry() : true;
};

export const installCardKeys = (view: EditorView) => {
	const onkeydown = (event: KeyboardEvent) => {
		if (event.defaultPrevented || event.isComposing) return;
		if (view.dom.ownerDocument.querySelector(MODAL)) return;
		const target = event.target instanceof Element ? event.target : null;
		const slot = target?.closest(SLOT);
		if (!slot || !view.dom.contains(slot)) return;
		const onCard = target === slot.querySelector("[role=region]");
		if (!onCard && !matchesEntry(event, LEAVE)) return;
		if (runKeyIn("upload-card", event, view)) event.stopPropagation();
	};
	view.dom.addEventListener("keydown", onkeydown);
	return () => view.dom.removeEventListener("keydown", onkeydown);
};
