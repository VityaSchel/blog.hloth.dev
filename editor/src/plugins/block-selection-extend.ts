import { NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isBlockSelection } from "./block-selection";
import { rangeAt } from "./block-selection-range";
import { anchorRange, extendTo } from "./block-selection-motion";

export const shiftClick = (view: EditorView, event: MouseEvent) => {
	const { selection } = view.state;
	if (!event.shiftKey || event.button !== 0) return false;
	const nodeBlock =
		selection instanceof NodeSelection && selection.node.isBlock;
	if (!isBlockSelection(selection) && !nodeBlock) return false;
	const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
	const anchor = anchorRange(selection);
	const block =
		hit && rangeAt(view.state.doc, hit.inside >= 0 ? hit.inside : hit.pos);
	const next = block && anchor && extendTo(selection, anchor, block);
	if (!next) return false;
	event.preventDefault();
	view.dispatch(view.state.tr.setSelection(next));
	return true;
};

export const extendToBlock = (view: EditorView, pos: number) => {
	const { selection } = view.state;
	const anchor = anchorRange(selection);
	const node = view.state.doc.nodeAt(pos);
	const block = node && { from: pos, to: pos + node.nodeSize };
	const next = block && anchor && extendTo(selection, anchor, block);
	if (!next) return false;
	view.dispatch(view.state.tr.setSelection(next));
	view.focus();
	return true;
};

export const shiftExtends = (
	view: EditorView,
	event: Event,
	pos: number | undefined,
) => {
	if (!(event instanceof MouseEvent) || !event.shiftKey) return false;
	if (event.button !== 0 || pos === undefined) return false;
	const { selection } = view.state;
	const nodeBlock =
		selection instanceof NodeSelection && selection.node.isBlock;
	if (!isBlockSelection(selection) && !nodeBlock) return false;
	if (!extendToBlock(view, pos)) return false;
	event.preventDefault();
	return true;
};

const caretInside = (view: EditorView, inside: number, pos: number) => {
	const { doc } = view.state;
	const node = inside >= 0 ? doc.nodeAt(inside) : null;
	if (!node) return null;
	const end = inside + node.nodeSize;
	const forward = pos <= inside + 1;
	const found = Selection.findFrom(
		doc.resolve(forward ? inside : end),
		forward ? 1 : -1,
		true,
	);
	return found && found.from >= inside && found.to <= end ? found : null;
};

export const clickIntoBlocks = (
	view: EditorView,
	pos: number,
	event: MouseEvent,
) => {
	if (!isBlockSelection(view.state.selection)) return false;
	if (event.button !== 0 || event.shiftKey || event.detail > 1) return false;
	const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
	const at = hit?.pos ?? pos;
	const { doc } = view.state;
	const $at = doc.resolve(at);
	const caret = $at.parent.inlineContent
		? TextSelection.create(doc, at)
		: (caretInside(view, hit?.inside ?? -1, at) ?? Selection.near($at, -1));
	view.dispatch(view.state.tr.setSelection(caret));
	return true;
};
