import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isInlineImage, specForNode } from "../mdx-doc/schema";
import {
	hasAttribute,
	jsxAttributes,
	withAttribute,
	type JsxAttribute,
} from "../mdx-doc/attributes";
import { UPLOAD_META } from "../save/transport";
import {
	addPlaceholders,
	focusReturnFrom,
	placeholderPosition,
	removePlaceholder,
} from "../plugins/upload";
import { albumAround, albumEnd, isBlankItem } from "./carousel";
import { uploadCard } from "./card-dom";
import { rememberUpload } from "./client";
import { queueUploads } from "./queue";
import { isBlankImage } from "./blank-batch";
import { forgetUpload, startUpload } from "./uploads.svelte";
import type { UploadSuccess } from "./protocol";
import { markLanding } from "./landing";
import { replaceInlineImage } from "./inline-upload";
import { withCompanions } from "./companions";

export type AssetRequest = { files: File[]; propName: string };

let host: ((request: AssetRequest) => string | null) | null = null;
let hosted: EditorView | null = null;

export const selectedAssetElement = () => {
	const selection = hosted?.state.selection;
	if (!hosted || !(selection instanceof NodeSelection)) return null;
	const dom = hosted.nodeDOM(selection.from);
	return dom instanceof Element ? dom : null;
};

export const assetView = () => hosted;

export const requestAssetUpload = (request: AssetRequest) =>
	host?.(request) ?? null;

const assetFirst = (
	attributes: JsxAttribute[],
	name: string,
	value: string,
): JsxAttribute[] =>
	hasAttribute(attributes, name)
		? withAttribute(attributes, name, { kind: "expression", value })
		: [{ kind: "expression", name, value }, ...attributes];

const replacedAttributes = (
	view: EditorView,
	pos: number,
	propName: string,
	result: UploadSuccess,
) => {
	const node = view.state.doc.nodeAt(pos);
	const props = (node && specForNode(node.type.name)?.props) ?? [];
	const prop = props.find((candidate) => candidate.name === propName);
	if (!node || prop?.kind !== "asset") return null;
	const { identifiers } = result;
	const attributes = withCompanions(
		assetFirst(
			jsxAttributes(node),
			prop.name,
			identifiers[prop.variant ?? 0] ?? identifiers[0],
		),
		prop,
		identifiers,
		props.map((candidate) => candidate.name),
	);
	return { node, attributes };
};

const replaceFirst = (
	view: EditorView,
	slug: string,
	file: File,
	propName: string,
	after: number,
	layout: "block" | "tile",
) => {
	let placeholder = -1;
	const dismiss = () => {
		const returnFocus = focusReturnFrom(view, placeholder);
		removePlaceholder(view, placeholder);
		forgetUpload(upload.id);
		returnFocus();
	};
	const upload = startUpload(
		slug,
		file,
		(result, settled) => {
			rememberUpload(result, file);
			const end = placeholderPosition(view.state, placeholder);
			removePlaceholder(view, placeholder);
			forgetUpload(settled.id);
			const before =
				end === undefined ? null : view.state.doc.resolve(end).nodeBefore;
			if (end === undefined || !before) return;
			const pos = end - before.nodeSize;
			const replaced = replacedAttributes(view, pos, propName, result);
			const tr = view.state.tr;
			const { selection } = view.state;
			if (replaced)
				tr.setNodeMarkup(pos, undefined, {
					...replaced.node.attrs,
					attributes: replaced.attributes,
				});
			if (selection instanceof NodeSelection && selection.from === pos)
				tr.setSelection(NodeSelection.create(tr.doc, pos));
			view.dispatch(tr.setMeta(UPLOAD_META, result.files[0]));
			markLanding([settled.id], view, tr);
		},
		undefined,
		dismiss,
	);
	[placeholder] = addPlaceholders(view, after, [
		{
			...uploadCard(upload.id, layout, dismiss),
			side: -1,
		},
	]);
	return upload.id;
};

export const hostAssetUploads = (view: EditorView, slug: string) => {
	hosted = view;
	host = ({ files, propName }) => {
		const { selection } = view.state;
		if (!(selection instanceof NodeSelection) || !files.length) return null;
		if (isInlineImage(selection.node))
			return replaceInlineImage(view, slug, files[0], selection.from);
		const after = selection.to;
		const carousel = albumAround(view.state.doc, selection.from);
		if (carousel && isBlankItem(selection.node))
			return queueUploads(view, slug, files, albumEnd(carousel))[0]?.id ?? null;
		if (!carousel && files.length > 1 && isBlankImage(selection.node))
			return (
				queueUploads(view, slug, files, after, "blank-image")[0]?.id ?? null
			);
		const layout = carousel ? "tile" : "block";
		const id = replaceFirst(view, slug, files[0], propName, after, layout);
		if (files.length > 1) queueUploads(view, slug, files.slice(1), after);
		return id;
	};
	return () => {
		host = null;
		hosted = null;
	};
};
