import type { Command, EditorState, Transaction } from "prosemirror-state";
import { NodeSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { componentNodeName, schema, specForNode } from "../mdx-doc/schema";
import { hasAttribute, jsxAttributes } from "../mdx-doc/attributes";

export const CAROUSEL = componentNodeName("Carousel");
export const GALLERY = componentNodeName("Gallery");

const ALBUMS = new Set([CAROUSEL, GALLERY]);

export const isAlbum = (node: PmNode | null | undefined): node is PmNode =>
	node !== null && node !== undefined && ALBUMS.has(node.type.name);

export const albumNode = (block: string, items: PmNode[]) =>
	schema.nodes[block].createChecked({ name: specForNode(block)?.name }, items);

export const albumLabel = (node: PmNode | null | undefined) =>
	String(node?.attrs.name ?? "Carousel");

export type AlbumRef = { pos: number; node: PmNode };

const resolve = (doc: PmNode, pos: number) =>
	doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));

export const albumAround = (doc: PmNode, pos: number): AlbumRef | null => {
	const $pos = resolve(doc, pos);
	for (let depth = $pos.depth; depth > 0; depth--)
		if (isAlbum($pos.node(depth)))
			return { pos: $pos.before(depth), node: $pos.node(depth) };
	return null;
};

export const albumAt = (doc: PmNode, pos: number): AlbumRef | null => {
	const after = resolve(doc, pos).nodeAfter;
	if (isAlbum(after)) return { pos, node: after };
	return albumAround(doc, pos);
};

export const albumEnd = ({ pos, node }: AlbumRef) => pos + node.nodeSize - 1;

export const isBlankItem = (item: PmNode) =>
	!hasAttribute(jsxAttributes(item), "src");

export const itemPositions = ({ pos, node }: AlbumRef) => {
	const positions: number[] = [];
	node.forEach((_, offset) => positions.push(pos + 1 + offset));
	return positions;
};

export const blankImage = () =>
	schema.nodes[componentNodeName("Image")].create({
		name: "Image",
		attributes: [{ kind: "string", name: "alt", value: "" }],
	});

export const moveItem = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
	delta: number,
): Transaction | null => {
	const target = index + delta;
	if (target < 0 || target >= carousel.node.childCount || delta === 0)
		return null;
	const item = carousel.node.child(index);
	const positions = itemPositions(carousel);
	const from = positions[index];
	const tr = state.tr.delete(from, from + item.nodeSize);
	const after = albumAt(tr.doc, carousel.pos)!;
	const landing =
		target >= after.node.childCount
			? albumEnd(after)
			: itemPositions(after)[target];
	tr.insert(landing, item);
	return tr.setSelection(NodeSelection.create(tr.doc, landing));
};

export const removeItem = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
): Transaction => {
	const item = carousel.node.child(index);
	const from = itemPositions(carousel)[index];
	if (carousel.node.childCount > 1)
		return state.tr.delete(from, from + item.nodeSize);
	return state.tr.replaceWith(from, from + item.nodeSize, blankImage());
};

export const selectedItem = (state: EditorState) => {
	const { selection } = state;
	if (!(selection instanceof NodeSelection)) return null;
	const $pos = selection.$from;
	if (!isAlbum($pos.parent)) return null;
	const carousel = albumAt(state.doc, $pos.before($pos.depth))!;
	return { carousel, index: $pos.index() };
};

export const deleteSelectedItem: Command = (state, dispatch) => {
	const item = selectedItem(state);
	if (!item) return false;
	dispatch?.(removeItem(state, item.carousel, item.index));
	return true;
};

export const splitCarousel = (
	state: EditorState,
	carousel: AlbumRef,
): Transaction => {
	const items: PmNode[] = [];
	carousel.node.forEach((item) => items.push(item));
	const tr = state.tr.replaceWith(
		carousel.pos,
		carousel.pos + carousel.node.nodeSize,
		items,
	);
	return tr.setSelection(NodeSelection.create(tr.doc, carousel.pos));
};

export const moveItemOut = (
	state: EditorState,
	carousel: AlbumRef,
	index: number,
): Transaction | null => {
	if (index < 0 || index >= carousel.node.childCount) return null;
	if (carousel.node.childCount === 1) return splitCarousel(state, carousel);
	const item = carousel.node.child(index);
	const from = itemPositions(carousel)[index];
	const landing = carousel.pos + carousel.node.nodeSize - item.nodeSize;
	const tr = state.tr.delete(from, from + item.nodeSize).insert(landing, item);
	return tr.setSelection(NodeSelection.create(tr.doc, landing));
};

export const blankItemsAt = (doc: PmNode, at: number) =>
	albumAround(doc, at)?.node.children.filter(isBlankItem).length ?? 0;
