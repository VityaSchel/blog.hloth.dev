import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { requestChrome } from "../plugins/chrome";

type Card = { run: () => void };

const cards = new WeakMap<Node, Card>();

export const registerCard = (dom: Node, card: Card) => cards.set(dom, card);

export const cardAt = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	return dom ? cards.get(dom) : undefined;
};

export const runBlank = (view: EditorView, pos: number) => {
	const card = cardAt(view, pos);
	card?.run();
	return Boolean(card);
};

export const selectAt = (view: EditorView, pos: number, focus = true) => {
	const node = view.state.doc.nodeAt(pos);
	if (!node || !NodeSelection.isSelectable(node)) return false;
	const selection = NodeSelection.create(view.state.doc, pos);
	if (!view.state.selection.eq(selection))
		view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
	if (focus) view.focus();
	return true;
};

export const openSettings = (view: EditorView, pos: number) => {
	selectAt(view, pos);
	return requestChrome(view, "inspect");
};
