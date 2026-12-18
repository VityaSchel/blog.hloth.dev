import type { Node as PmNode } from "prosemirror-model";
import {
	NodeSelection,
	Selection,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { attributeValue, jsxAttributes } from "../../mdx-doc/attributes";
import { textOf } from "../../mdx-doc/text-attribute";
import { namedAttribute } from "../inspector/inspector-values";
import { chromeKey } from "../../plugins/chrome-key";
import {
	albumAround,
	albumAt,
	isBlankItem,
	itemPositions,
	moveItem,
	removeItem,
	selectedItem,
	type AlbumRef,
} from "../../media/carousel";

export type ItemKind = "image" | "video";

export type ItemRow = {
	index: number;
	pos: number;
	kind: ItemKind;
	name: string;
	src: string | null;
	alt: string;
	blank: boolean;
};

export type NameOf = (pos: number, src: string | null) => string | null;

const kindOf = (item: PmNode): ItemKind =>
	item.attrs.name === "Video" ? "video" : "image";

const altText = (attributes: ReturnType<typeof jsxAttributes>) => {
	const attribute = namedAttribute(attributes, "alt");
	return (
		textOf(attribute) ??
		(attribute && "value" in attribute ? attribute.value : "")
	);
};

export const itemRows = (
	carousel: AlbumRef,
	nameOf: NameOf = () => null,
): ItemRow[] => {
	const positions = itemPositions(carousel);
	return carousel.node.children.map((item, index) => {
		const attributes = jsxAttributes(item);
		const src = attributeValue(attributes, "src") ?? null;
		const kind = kindOf(item);
		const fallback = `${kind === "video" ? "Video" : "Image"} ${index + 1}`;
		return {
			index,
			pos: positions[index],
			kind,
			name: nameOf(positions[index], src) ?? src ?? fallback,
			src,
			alt: altText(attributes),
			blank: isBlankItem(item),
		};
	});
};

export const hasAlt = (row: ItemRow) => row.alt.trim() !== "";

export const missingAlt = (rows: ItemRow[]) =>
	rows.filter((row) => !hasAlt(row)).length;

export const nextMissing = (rows: ItemRow[], after = -1) => {
	for (let step = 1; step <= rows.length; step += 1) {
		const row = rows[(after + step + rows.length) % rows.length];
		if (row && !hasAlt(row)) return row.index;
	}
	return null;
};

const plural = (count: number, one: string) =>
	`${count} ${count === 1 ? one : `${one}s`}`;

export const countText = (rows: ItemRow[]) => {
	const missing = missingAlt(rows);
	const count = plural(rows.length, "item");
	return missing ? `${count} · ${missing} without alt` : count;
};

export const itemTitle = (index: number, count: number) =>
	`Item ${index + 1} of ${count}`;

export const rowLabel = (row: ItemRow, count: number) =>
	`${row.name}, ${itemTitle(row.index, count).toLowerCase()}, ${hasAlt(row) ? `alt: ${row.alt.trim().replace(/\s+/g, " ")}` : "no alt text"}`;

export const removeAt = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
): Transaction => {
	if (carousel.node.childCount > 1)
		return closeHistory(removeItem(state, carousel, index).scrollIntoView());
	const { pos, node } = carousel;
	const tr = state.tr.delete(pos, pos + node.nodeSize);
	const near = Selection.near(
		tr.doc.resolve(Math.min(pos, tr.doc.content.size)),
	);
	return closeHistory(tr.setSelection(near).scrollIntoView());
};

export const moveAt = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
	delta: number,
) => {
	const tr = moveItem(state, carousel, index, delta);
	return tr ? closeHistory(tr.scrollIntoView()) : null;
};

export const selectItem = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
): Transaction | null => {
	const at = itemPositions(carousel)[index];
	if (at === undefined) return null;
	return state.tr
		.setSelection(NodeSelection.create(state.doc, at))
		.setMeta(chromeKey, "reveal");
};

export const stepSelected = (state: EditorState, delta: number) => {
	const item = selectedItem(state);
	if (!item) return null;
	const target = item.index + delta;
	if (target < 0 || target >= item.carousel.node.childCount)
		return { tr: null, item };
	return { tr: selectItem(state, item.carousel, target), item };
};

export const carouselOf = (state: EditorState, pos: number) =>
	albumAt(state.doc, pos);

export type ItemAnchor = { node: PmNode; count: number };

export const itemAnchor = (
	carousel: AlbumRef,
	index: number,
): ItemAnchor | null =>
	index < carousel.node.childCount
		? { node: carousel.node.child(index), count: carousel.node.childCount }
		: null;

export const followItem = (
	carousel: AlbumRef | null,
	index: number,
	anchor: ItemAnchor,
): ItemAnchor | null => {
	if (!carousel || carousel.node.childCount !== anchor.count) return null;
	const node = carousel.node.child(index);
	if (node === anchor.node) return anchor;
	if (node.type !== anchor.node.type) return null;
	if (node.attrs.name !== anchor.node.attrs.name) return null;
	let moved = false;
	carousel.node.forEach((child) => {
		if (child === anchor.node) moved = true;
	});
	return moved ? null : { node, count: anchor.count };
};

export const itemFollower = (doc: () => PmNode, pos: number, index: number) => {
	const at = albumAround(doc(), pos);
	let anchor = at && itemAnchor(at, index);
	return () => {
		anchor = anchor && followItem(albumAround(doc(), pos), index, anchor);
		return anchor !== null;
	};
};
