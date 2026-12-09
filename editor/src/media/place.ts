import {
	NodeSelection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { Fragment, Slice, type Node as PmNode } from "prosemirror-model";
import { dropPoint } from "prosemirror-transform";
import { componentNodeName, schema } from "../mdx-doc/schema";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { withAttribute, type JsxAttribute } from "../mdx-doc/attributes";
import { withCompanions } from "./companions";
import { albumAround, albumNode, isBlankItem, itemPositions } from "./carousel";
import type { AlbumBlock } from "./batch-outcome";
import type { UploadSuccess } from "./protocol";
import type { UploadState } from "./machine";

export const assetKind = (files: string[]) =>
	files[0]?.endsWith(".webm") ? "Video" : "Image";

export const assetAttributes = (
	result: Pick<UploadSuccess, "files" | "identifiers">,
	base: JsxAttribute[] = [],
): JsxAttribute[] => {
	const props = componentSpec(assetKind(result.files))?.props ?? [];
	let attributes = withCompanions(
		withAttribute(base, "src", {
			kind: "expression",
			value: result.identifiers[0],
		}),
		props.find((prop) => prop.name === "src"),
		result.identifiers,
		props.map((prop) => prop.name),
	);
	if (
		!attributes.some(
			(attribute) => "name" in attribute && attribute.name === "alt",
		)
	)
		attributes = [...attributes, { kind: "string", name: "alt", value: "" }];
	return attributes;
};

export const assetNode = (
	result: Pick<UploadSuccess, "files" | "identifiers">,
) => {
	const name = assetKind(result.files);
	return schema.nodes[componentNodeName(name)].createChecked({
		name,
		attributes: assetAttributes(result),
	});
};

const fillBlank = (
	state: EditorState,
	at: number,
	node: PmNode,
	blank: number | null,
): Transaction | null => {
	const carousel = albumAround(state.doc, at);
	if (blank === null || !carousel) return null;
	const target = itemPositions(carousel).filter((_, index) =>
		isBlankItem(carousel.node.child(index)),
	)[blank];
	if (target === undefined) return null;
	const item = state.doc.nodeAt(target)!;
	return state.tr.replaceWith(target, target + item.nodeSize, node);
};

const insertBlock = (state: EditorState, at: number, node: PmNode) => {
	const $at = state.doc.resolve(at);
	const target = $at.parent.canReplaceWith($at.index(), $at.index(), node.type)
		? at
		: (dropPoint(state.doc, at, new Slice(Fragment.from(node), 0, 0)) ?? at);
	return { tr: state.tr.insert(target, node), end: target + node.nodeSize };
};

export const placeUpload = (
	state: EditorState,
	at: number,
	result: Pick<UploadSuccess, "files" | "identifiers">,
	blank: number | null = 0,
): Transaction => {
	const node = assetNode(result);
	return fillBlank(state, at, node, blank) ?? insertBlock(state, at, node).tr;
};

export const selectPlaced = (tr: Transaction, end: number) => {
	const node = tr.doc.resolve(end).nodeBefore;
	return node && NodeSelection.isSelectable(node)
		? tr.setSelection(NodeSelection.create(tr.doc, end - node.nodeSize))
		: tr;
};

export const placeSelected = (
	state: EditorState,
	at: number,
	result: Pick<UploadSuccess, "files" | "identifiers">,
): Transaction => {
	const node = assetNode(result);
	const { tr, end } = insertBlock(state, at, node);
	return selectPlaced(tr, end);
};

export const placeAlbum = (
	state: EditorState,
	at: number,
	results: Pick<UploadSuccess, "files" | "identifiers">[],
	block: AlbumBlock = "carousel",
) => insertBlock(state, at, albumNode(block, results.map(assetNode)));

export const dispatchPlacement = (
	view: { state: EditorState; dispatch: (tr: Transaction) => void },
	tr: Transaction,
) => {
	view.dispatch(closeHistory(tr));
	view.dispatch(closeHistory(view.state.tr));
};

export const settledNoun = (state: UploadState) =>
	state.phase === "done" && assetKind(state.result.files) === "Video"
		? "video"
		: "image";
