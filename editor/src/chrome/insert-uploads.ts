import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { componentNodeName, schema } from "../mdx-doc/schema";
import { ingestFiles } from "../media-drop";
import { albumEnd } from "../media/carousel";
import type { SettleTarget } from "../media/batch-outcome";
import { ACCEPT, pickFiles } from "../media/client";
import { requestAssetUpload } from "../media/replace";
import { insertInlineImage } from "../media/inline-upload";
import { componentByName } from "./insert-components";
import {
	planInsert,
	planInsertPosition,
	type InsertOrigin,
	type UploadPlan,
} from "./insert-plan";
import { consumeQuery, placeNode, restoreOrigin } from "./insert-run";
import type { Insertable } from "./insertables";

export type UploadRow = Extract<Insertable, { kind: "upload" }>;

const IMAGE = componentNodeName("Image");

const intoGap = (
	view: EditorView,
	slug: string,
	files: File[],
	origin: InsertOrigin,
	target: SettleTarget,
) => {
	const type = schema.nodes[IMAGE];
	const plan = planInsertPosition(view.state, origin, type, "top");
	if (!plan) return false;
	const tr = view.state.tr;
	if (origin.slash) tr.delete(origin.slash.from, origin.slash.to);
	const from = tr.mapping.map(plan.from, -1);
	const to = Math.max(from, tr.mapping.map(plan.to, 1));
	const $from = tr.doc.resolve(from);
	if (to > from && $from.parent.canReplace($from.index(), $from.index() + 1))
		tr.delete(from, to);
	view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(from))));
	ingestFiles(view, slug, files, from, target);
	return true;
};

const intoCarousel = (
	view: EditorView,
	slug: string,
	files: File[],
	origin: InsertOrigin,
) => {
	const at = placeNode(view, origin, componentByName("Carousel"), "top");
	const node = at === null ? null : view.state.doc.nodeAt(at);
	if (at === null || !node) return false;
	view.dispatch(
		view.state.tr.setSelection(NodeSelection.create(view.state.doc, at)),
	);
	ingestFiles(view, slug, files, albumEnd({ pos: at, node }));
	return true;
};

const intoPanorama = (
	view: EditorView,
	files: File[],
	origin: InsertOrigin,
) => {
	const at = placeNode(view, origin, componentByName("Panorama"), "top");
	if (at === null) return false;
	view.dispatch(
		view.state.tr.setSelection(NodeSelection.create(view.state.doc, at + 1)),
	);
	return requestAssetUpload({ files, propName: "src" }) !== null;
};

const intoLine = (
	view: EditorView,
	slug: string,
	file: File,
	origin: InsertOrigin,
) => {
	const { doc } = view.state;
	const caret = origin.caret ?? -1;
	const $caret = caret >= 0 && caret <= doc.content.size && doc.resolve(caret);
	if ($caret && $caret.parent.inlineContent && !$caret.parent.type.spec.code)
		return insertInlineImage(view, slug, file, caret) !== null;
	const at = placeNode(view, origin, schema.nodes.paragraph.create(), "nest");
	return at !== null && insertInlineImage(view, slug, file, at + 1) !== null;
};

export const startUploads = (
	view: EditorView,
	slug: string,
	plan: UploadPlan<File>,
	origin: InsertOrigin,
) => {
	const placed =
		plan.as === "inline"
			? intoLine(view, slug, plan.files[0], origin)
			: plan.as === "panorama"
				? intoPanorama(view, plan.files, origin)
				: plan.as === "carousel" && plan.files.length === 1
					? intoCarousel(view, slug, plan.files, origin)
					: intoGap(
							view,
							slug,
							plan.files,
							origin,
							plan.as === "gallery" ? "gallery" : "gap",
						);
	view.focus();
	return placed;
};

export const pickAndUpload = async (
	view: EditorView,
	slug: string,
	row: UploadRow,
	from: InsertOrigin,
	fallback?: (files: File[]) => void,
) => {
	const origin = consumeQuery(view, from);
	const files = await pickFiles({
		accept: ACCEPT[row.accept],
		multiple: row.multiple,
	});
	if (view.isDestroyed) return;
	const plan = planInsert(files, row.as);
	if (!plan) return restoreOrigin(view, origin);
	if (!startUploads(view, slug, plan, origin)) fallback?.(plan.files);
};
