import type { Node as PmNode } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { specForNode } from "../mdx-doc/schema";
import { jsxAttributes } from "../mdx-doc/attributes";
import { placeCompanion } from "./companions";

type Poster = { src: string; poster: string | null };

export type PosterOwner = Poster & {
	near: number;
	ordinal: number;
	count: number;
};

const expressionOf = (node: PmNode, name: string) => {
	const attribute = jsxAttributes(node).find(
		(entry) => "name" in entry && entry.name === name,
	);
	return attribute?.kind === "expression" ? attribute.value : null;
};

const owns = (node: PmNode, { src, poster }: Poster) =>
	specForNode(node.type.name)?.name === "Video" &&
	expressionOf(node, "src") === src &&
	expressionOf(node, "poster") === poster;

const ownersOf = (doc: PmNode, poster: Poster) => {
	const found: number[] = [];
	doc.descendants((node, pos) => {
		if (!owns(node, poster)) return true;
		found.push(pos);
		return false;
	});
	return found;
};

export const posterOwner = (
	doc: PmNode,
	poster: Poster,
	near: number,
): PosterOwner => {
	const found = ownersOf(doc, poster);
	return {
		...poster,
		near,
		ordinal: found.indexOf(near),
		count: found.length,
	};
};

export const posterOwnerAt = (doc: PmNode, owner: PosterOwner) => {
	const found = ownersOf(doc, owner);
	if (found.length === owner.count && owner.ordinal >= 0)
		return found[owner.ordinal];
	const distance = (pos: number) => Math.abs(pos - owner.near);
	return found.reduce<number | null>(
		(best, pos) =>
			best === null || distance(pos) < distance(best) ? pos : best,
		null,
	);
};

export const withPoster = (node: PmNode, identifier: string) =>
	placeCompanion(
		jsxAttributes(node),
		["poster", { kind: "expression", value: identifier }],
		specForNode(node.type.name)?.props.map((prop) => prop.name) ?? [],
	);

export const applyFramePoster = (
	view: EditorView,
	owner: PosterOwner,
	identifier: string,
) => {
	const pos = posterOwnerAt(view.state.doc, owner);
	const node = pos === null ? null : view.state.doc.nodeAt(pos);
	if (pos === null || !node) return false;
	const { selection } = view.state;
	const tr = view.state.tr.setNodeMarkup(pos, undefined, {
		...node.attrs,
		attributes: withPoster(node, identifier),
	});
	if (selection instanceof NodeSelection && selection.from === pos)
		tr.setSelection(NodeSelection.create(tr.doc, pos));
	view.dispatch(tr);
	return true;
};
