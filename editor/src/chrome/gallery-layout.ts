import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import {
	GALLERY_LAYOUTS,
	galleryLayouts,
	type GalleryLayoutName,
} from "blog.hloth.dev-shared/src/gallery-layouts";
import {
	attributeValue,
	jsxAttributes,
	withAttribute,
	type JsxAttribute,
} from "../mdx-doc/attributes";

export type LayoutChoice = {
	key: GalleryLayoutName;
	label: string;
	reason: string | null;
};

const LABELS: Record<GalleryLayoutName, string> = {
	rows: "Rows",
	featured: "Featured",
	columns: "Columns",
};

const NOTES: Record<GalleryLayoutName, string> = {
	rows: "Pictures in rows that fill the column.",
	featured: "The first picture large, the rest beside or below it.",
	columns: "Whole pictures in two or three columns.",
};

const COUNTS = Array.from({ length: 10 }, (_, index) => index + 1);

const isLayout = (value: unknown): value is GalleryLayoutName =>
	GALLERY_LAYOUTS.includes(value as GalleryLayoutName);

export const layoutOf = (attributes: JsxAttribute[]): GalleryLayoutName => {
	const value = attributeValue(attributes, "layout");
	return isLayout(value) ? value : "rows";
};

export const withLayout = (
	attributes: JsxAttribute[],
	layout: GalleryLayoutName,
): JsxAttribute[] =>
	withAttribute(
		attributes,
		"layout",
		layout === "rows" ? null : { kind: "string", value: layout },
	);

export const withoutLayout = (attributes: JsxAttribute[]) =>
	withAttribute(attributes, "layout", null);

const needs = (layout: GalleryLayoutName) => {
	const fewest = COUNTS.find((count) => galleryLayouts(count).includes(layout));
	return fewest ? `${fewest} or more pictures` : "more pictures";
};

export const layoutReason = (
	layout: GalleryLayoutName,
	count: number,
): string | null => {
	if (layout === "rows" || galleryLayouts(count).includes(layout)) return null;
	return `${LABELS[layout]} needs ${needs(layout)}`;
};

export const layoutChoices = (count: number): LayoutChoice[] =>
	GALLERY_LAYOUTS.map((key) => ({
		key,
		label: LABELS[key],
		reason: layoutReason(key, count),
	}));

export const layoutNote = (layout: GalleryLayoutName, count: number) => {
	const own = layoutReason(layout, count);
	const others = layoutChoices(count)
		.filter(({ key, reason }) => reason && key !== layout)
		.map(({ reason }) => `${reason}.`);
	const lead = own ? `${own}, so it shows as rows.` : NOTES[layout];
	return [lead, ...others].join(" ");
};

export const galleryLayoutAt = (doc: PmNode, pos: number) => {
	const node = doc.nodeAt(pos);
	if (node?.type !== schema.nodes.gallery) return null;
	const layout = layoutOf(jsxAttributes(node));
	return {
		layout,
		choices: layoutChoices(node.childCount),
		note: layoutNote(layout, node.childCount),
	};
};

export const layoutLoss = (node: PmNode): string | null => {
	if (node.type !== schema.nodes.gallery) return null;
	const layout = layoutOf(jsxAttributes(node));
	return layout === "rows"
		? null
		: `A carousel drops the ${LABELS[layout]} layout.`;
};
