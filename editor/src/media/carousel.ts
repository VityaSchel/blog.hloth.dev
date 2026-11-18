import type { Command, EditorState, Transaction } from "prosemirror-state";
import { NodeSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { componentNodeName, schema } from "../mdx-doc/schema";
import { hasAttribute, jsxAttributes } from "../mdx-doc/attributes";

export const CAROUSEL = componentNodeName("Carousel");

export type CarouselRef = { pos: number; node: PmNode };

const resolve = (doc: PmNode, pos: number) =>
	doc.resolve(Math.max(0, Math.min(pos, doc.content.size)));

export const carouselAround = (
	doc: PmNode,
	pos: number,
): CarouselRef | null => {
	const $pos = resolve(doc, pos);
	for (let depth = $pos.depth; depth > 0; depth--)
		if ($pos.node(depth).type.name === CAROUSEL)
			return { pos: $pos.before(depth), node: $pos.node(depth) };
	return null;
};

export const carouselAt = (doc: PmNode, pos: number): CarouselRef | null => {
	const after = resolve(doc, pos).nodeAfter;
	if (after?.type.name === CAROUSEL) return { pos, node: after };
	return carouselAround(doc, pos);
};

export const carouselEnd = ({ pos, node }: CarouselRef) =>
	pos + node.nodeSize - 1;

export const isBlankItem = (item: PmNode) =>
	!hasAttribute(jsxAttributes(item), "src");

export const itemPositions = ({ pos, node }: CarouselRef) => {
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
	carousel: CarouselRef,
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
	const after = carouselAt(tr.doc, carousel.pos)!;
	const landing =
		target >= after.node.childCount
			? carouselEnd(after)
			: itemPositions(after)[target];
	tr.insert(landing, item);
	return tr.setSelection(NodeSelection.create(tr.doc, landing));
};

export const removeItem = (
	state: EditorState,
	carousel: CarouselRef,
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
	if ($pos.parent.type.name !== CAROUSEL) return null;
	const carousel = carouselAt(state.doc, $pos.before($pos.depth))!;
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
	carousel: CarouselRef,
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
	carousel: CarouselRef,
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
	carouselAround(doc, at)?.node.children.filter(isBlankItem).length ?? 0;
