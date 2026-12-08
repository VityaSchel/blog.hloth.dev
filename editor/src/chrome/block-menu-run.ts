import {
	NodeSelection,
	Selection,
	TextSelection,
	type Command,
	type EditorState,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "../plugins/block-selection";
import { definitionAround, revealReference } from "../footnotes";
import { runEntry } from "../commands/run";
import { addCaption, selectBlock } from "./blocks";
import { turnSelectedInto } from "./block-selection-commands";
import { isWrapper } from "./block-scope";
import { turnWrapperInto, type WrapperKey } from "./wrapper-commands";
import { blockTurnInto } from "./turn-into";
import { convertImageForm, type ImageForm } from "./image-conversions";
import { albumAt, splitCarousel } from "../media/carousel";
import { wrapIntoAlbum, type AlbumKind } from "../media/album-wrap";
import { targetPos, type Target } from "./surfaces";
import { toggleHeaderRow } from "./tables";
import type { ActionId } from "./block-actions";
import { inGallery } from "./caption-target";

export type MenuHandlers = {
	oninsert: (above: boolean) => void;
	onsettings: (pos: number) => void;
	onsource: (pos: number) => void;
	onaddmedia: (pos: number) => void;
	oncaption: (pos: number) => void;
};

export const targetRange = (state: EditorState, target: Target) => {
	if (target.kind === "range") return { from: target.from, to: target.to };
	const pos = targetPos(target);
	return { from: pos, to: pos + (state.doc.nodeAt(pos)?.nodeSize ?? 0) };
};

const inFootnote = (state: EditorState, pos: number) =>
	definitionAround(state.doc.resolve(pos + 1)) !== null;

const caretInside = (selection: Selection, from: number, to: number) =>
	selection instanceof TextSelection &&
	selection.empty &&
	selection.head > from &&
	selection.head < to
		? selection.head
		: null;

export const blockModeFor = (
	state: EditorState,
	target: Target,
): Selection | null => {
	const { from, to } = targetRange(state, target);
	if (to <= from || inFootnote(state, from)) return null;
	const { selection } = state;
	if (isBlockSelection(selection) && selection.from === from)
		if (selection.to === to) return selection;
	const back = caretInside(selection, from, to);
	try {
		return BlockSelection.create(state.doc, { from, to }, false, back);
	} catch {
		return null;
	}
};

export const enterBlockMode = (view: EditorView, target: Target) => {
	const next = blockModeFor(view.state, target);
	if (next && next !== view.state.selection)
		view.dispatch(view.state.tr.setSelection(next));
	return next !== null;
};

const runOn = (view: EditorView, command: Command) => {
	view.focus();
	return command(view.state, view.dispatch, view);
};

const caretAtEnd = (view: EditorView, pos: number) => {
	const node = view.state.doc.nodeAt(pos);
	if (!node) return;
	const end = view.state.doc.resolve(pos + node.nodeSize);
	view.dispatch(view.state.tr.setSelection(Selection.near(end, -1)));
};

export const applyStyle = (view: EditorView, target: Target, key: string) => {
	enterBlockMode(view, target);
	const pos = targetPos(target);
	const node = view.state.doc.nodeAt(pos);
	if (target.kind === "block" && node && isWrapper(node)) {
		runOn(view, turnWrapperInto(pos, key as WrapperKey));
		return;
	}
	const style = blockTurnInto.find((entry) => entry.key === key);
	if (!style?.run || !runOn(view, turnSelectedInto(style.run))) return;
	if (target.kind === "block") caretAtEnd(view, view.state.selection.from);
};

export const applyForm = (view: EditorView, target: Target, form: ImageForm) =>
	target.kind === "range"
		? runOn(view, wrapIntoAlbum(target, form as AlbumKind))
		: runOn(view, convertImageForm(targetPos(target), form));

export const splitInto = (view: EditorView, pos: number) => {
	const carousel = albumAt(view.state.doc, pos);
	view.focus();
	if (carousel) view.dispatch(splitCarousel(view.state, carousel));
};

const REGISTRY: ActionId[] = [
	"block.duplicate",
	"block.moveUp",
	"block.moveDown",
	"block.delete",
];

export const runBlockAction = (
	view: EditorView,
	target: Target,
	id: ActionId,
	handlers: MenuHandlers,
) => {
	const pos = targetPos(target);
	if (id === "block.goToReference") {
		const label = definitionAround(view.state.doc.resolve(pos + 1));
		return label !== null && runOn(view, revealReference(label));
	}
	enterBlockMode(view, target);
	if (REGISTRY.includes(id)) {
		view.focus();
		return runEntry(id, view);
	}
	if (id === "block.insertBelow" || id === "block.insertAbove")
		return handlers.oninsert(id === "block.insertAbove");
	if (id === "block.addMedia") return handlers.onaddmedia(pos);
	if (id === "block.addCaption" && !inGallery(view.state.doc, pos))
		return runOn(view, addCaption(pos));
	if (id === "block.headerRow") return runOn(view, toggleHeaderRow(pos));
	const node = view.state.doc.nodeAt(pos);
	if (node)
		view.dispatch(
			view.state.tr.setSelection(selectBlock(view.state.doc, pos, node)),
		);
	if (id === "block.settings") handlers.onsettings(pos);
	if (id === "block.addCaption") handlers.oncaption(pos);
	if (id === "block.source") handlers.onsource(pos);
};

export const menuTarget = (state: EditorState, pos: number): Target => {
	const { selection } = state;
	if (
		isBlockSelection(selection) &&
		pos >= selection.from &&
		pos < selection.to &&
		selection.blocks.length > 1
	)
		return { kind: "range", from: selection.from, to: selection.to };
	return { kind: "block", pos };
};

export const hotkeyMenuPos = (state: EditorState, pos: number) => {
	const { selection } = state;
	const picture =
		selection instanceof NodeSelection && inGallery(state.doc, selection.from);
	return picture ? selection.from : pos;
};

export const lastBlockOf = (state: EditorState, target: Target) => {
	if (target.kind !== "range") return targetPos(target);
	const $to = state.doc.resolve(target.to);
	return target.to - ($to.nodeBefore?.nodeSize ?? 0);
};
