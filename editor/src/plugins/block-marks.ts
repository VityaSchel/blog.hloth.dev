import { Plugin, TextSelection, type EditorState } from "prosemirror-state";
import type { Mark } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { inInlineSlot } from "./component-lock";
import { componentMarkRange, type Range } from "./component-marks";
import { isBlockComponentMark } from "../nodeviews/paragraph";

type MarkedRange = Range & { mark: Mark };

const blockMarkRange = (
	state: EditorState,
	pos: number,
): MarkedRange | null => {
	const range = [pos, pos - 1]
		.filter((at) => at >= 0)
		.map((at) => componentMarkRange(state.doc, at))
		.find((found) => found && found.from <= pos && found.to >= pos);
	if (!range) return null;
	const mark = state.doc.nodeAt(range.from)?.marks.find(isBlockComponentMark);
	return mark ? { ...range, mark } : null;
};

const caretRange = (state: EditorState, pos: number, at: number) =>
	state.selection.empty && state.selection.from === pos
		? blockMarkRange(state, at)
		: null;

const slotEdge = (state: EditorState, pos: number, inside: number | null) => {
	const range = inside === pos ? caretRange(state, pos, pos) : null;
	return range?.from === pos ? range : null;
};

const slotEnd = (view: EditorView, pos: number) => {
	const range = caretRange(view.state, pos, pos - 1);
	const anchor = view.dom.ownerDocument.getSelection()?.anchorNode ?? null;
	return range?.to === pos && inInlineSlot(view, anchor) ? range : null;
};

const placeCaretInside = (view: EditorView, pos: number) => {
	const { node, offset } = view.domAtPos(pos + 1);
	if (node.nodeType !== Node.TEXT_NODE || offset < 1) return;
	const selection = view.dom.ownerDocument.getSelection();
	if (!selection) return;
	if (selection.anchorNode === node && selection.anchorOffset === offset - 1)
		return;
	selection.collapse(node, offset - 1);
	(
		view as unknown as { domObserver: { setCurSelection(): void } }
	).domObserver.setCurSelection();
};

const typeIntoMark = (
	view: EditorView,
	event: InputEvent,
	inside: number | null,
) => {
	const { state } = view;
	const { from } = state.selection;
	if (event.inputType !== "insertText" || !event.data) return false;
	const start = slotEdge(state, from, inside);
	const range = start ?? slotEnd(view, from);
	if (!range) return false;
	event.preventDefault();
	const $from = state.doc.resolve(from);
	const edge = start ? $from.nodeAfter : $from.nodeBefore;
	const marks = edge?.marks ?? [range.mark];
	const tr = state.tr.insert(from, state.schema.text(event.data, marks));
	view.dispatch(
		tr
			.setSelection(TextSelection.create(tr.doc, from + event.data.length))
			.scrollIntoView(),
	);
	return true;
};

const enterInsideMark = (state: EditorState) => {
	const { from, to } = state.selection;
	const range = blockMarkRange(state, from);
	if (!range || (from === range.from && to === range.to)) return false;
	return from < range.to && to <= range.to;
};

const CARET_KEYS = new Set([
	"ArrowLeft",
	"ArrowRight",
	"ArrowUp",
	"ArrowDown",
	"Home",
	"End",
	"PageUp",
	"PageDown",
]);

const CONTROL_CARET_KEYS = new Set(["a", "b", "e", "f", "n", "p", "v"]);

const movesCaret = (event: KeyboardEvent) =>
	CARET_KEYS.has(event.key) ||
	(event.ctrlKey && CONTROL_CARET_KEYS.has(event.key.toLowerCase()));

export const blockMarkGuard = () => {
	let inside: number | null = null;
	const keepInside = (view: EditorView) => {
		const { from } = view.state.selection;
		if (inside !== null && !slotEdge(view.state, from, inside)) inside = null;
		if (inside !== null && view.hasFocus()) placeCaretInside(view, from);
	};
	return new Plugin({
		view: (view) => {
			const { ownerDocument } = view.dom;
			const onSelection = () => keepInside(view);
			ownerDocument.addEventListener("selectionchange", onSelection);
			return {
				update: keepInside,
				destroy: () =>
					ownerDocument.removeEventListener("selectionchange", onSelection),
			};
		},
		props: {
			handleClick: (view, pos, event) => {
				const range = blockMarkRange(view.state, pos);
				inside =
					range && range.from === pos && inInlineSlot(view, event.target)
						? pos
						: null;
				setTimeout(() => {
					if (slotEdge(view.state, view.state.selection.from, inside))
						placeCaretInside(view, view.state.selection.from);
				});
				return false;
			},
			handleKeyDown: (view, event) => {
				if (movesCaret(event)) inside = null;
				return (
					event.key === "Enter" &&
					!event.shiftKey &&
					enterInsideMark(view.state)
				);
			},
			handleDOMEvents: {
				mousedown: () => {
					inside = null;
				},
				beforeinput: (view, event) => typeIntoMark(view, event, inside),
			},
		},
	});
};
