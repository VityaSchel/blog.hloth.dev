import {
	NodeSelection,
	TextSelection,
	type Command,
	type EditorState,
	type Selection,
	type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import { besideComponent } from "../chrome/block-mode-exit";
import { paragraphBeside } from "../chrome/blocks";
import { CAROUSEL } from "../media/carousel";

export const selectedComponent = (selection: Selection) =>
	selection instanceof NodeSelection &&
	selection.node.isBlock &&
	isComponentBlock(selection.node)
		? selection
		: null;

let escapedTo: Selection | null = null;

export const selectedByEscape = (state: EditorState) =>
	escapedTo !== null && state.selection === escapedTo;

export const carouselSelectParent: Command = (state, dispatch) => {
	const item = selectedComponent(state.selection);
	if (item?.$from.parent.type.name !== CAROUSEL) return false;
	if (!dispatch) return true;
	const carousel = NodeSelection.create(state.doc, item.$from.before());
	const tr = state.tr.setSelection(carousel).scrollIntoView();
	escapedTo = tr.selection;
	dispatch(tr);
	return true;
};

const caretBeside = (doc: EditorState["doc"], selection: NodeSelection) =>
	selection.node.isInline
		? TextSelection.create(doc, selection.to)
		: besideComponent(doc, selection.from, selection.to);

export const componentLeave: Command = (state, dispatch) => {
	const { selection } = state;
	if (!(selection instanceof NodeSelection)) return false;
	const caret = caretBeside(state.doc, selection);
	dispatch?.(state.tr.setSelection(caret).scrollIntoView());
	return true;
};

export const nodeEscape: Command = (state, dispatch, view) =>
	carouselSelectParent(state, dispatch, view) ||
	componentLeave(state, dispatch, view);

const paragraphSpot = (state: EditorState, after: number) => {
	const { paragraph } = schema.nodes;
	let $pos = state.doc.resolve(after);
	while (!$pos.parent.canReplaceWith($pos.index(), $pos.index(), paragraph)) {
		if ($pos.depth === 0) return null;
		$pos = state.doc.resolve($pos.after());
	}
	return $pos.pos;
};

export const paragraphAfterComponent = (
	state: EditorState,
): Transaction | null => {
	const component = selectedComponent(state.selection);
	const at = component ? paragraphSpot(state, component.to) : null;
	return at === null ? null : paragraphBeside(state.tr, at).scrollIntoView();
};

const insertText = (view: EditorView, text: string) => {
	const { from, to } = view.state.selection;
	const typed = () => view.state.tr.insertText(text, from, to);
	const handled = view.someProp("handleTextInput", (handle) =>
		handle(view, from, to, text, typed),
	);
	if (!handled) view.dispatch(typed());
};

export const typeAfterComponent = (view: EditorView, text: string) => {
	const tr = paragraphAfterComponent(view.state);
	if (!tr) return false;
	view.dispatch(tr);
	insertText(view, text);
	return true;
};

const startsComposition = (event: KeyboardEvent) =>
	!event.isComposing &&
	(event.key === "Process" || event.key === "Dead" || event.keyCode === 229);

const printable = (event: KeyboardEvent) =>
	!event.isComposing &&
	event.key.length === 1 &&
	!event.metaKey &&
	!event.ctrlKey;

export const nodeTypingKeydown = (view: EditorView, event: KeyboardEvent) => {
	if (!selectedComponent(view.state.selection)) return false;
	if (startsComposition(event)) {
		const tr = paragraphAfterComponent(view.state);
		if (tr) view.dispatch(tr);
		return false;
	}
	if (!printable(event)) return false;
	event.preventDefault();
	if (event.key !== " ") typeAfterComponent(view, event.key);
	return true;
};
