import { NodeSelection, type EditorState } from "prosemirror-state";
import { isComponentBlock } from "../mdx-doc/schema";
import { isBlockSelection } from "../plugins/block-selection";

export type ContextHit = {
	grip: number | null;
	table: boolean;
	inside: number | null;
	component: number | null;
};

export type ContextDecision =
	{ kind: "native" } | { kind: "table" } | { kind: "menu"; pos: number };

const NATIVE: ContextDecision = { kind: "native" };

const selectedAt = (state: EditorState, pos: number) => {
	const { selection } = state;
	if (isBlockSelection(selection))
		return pos >= selection.from && pos < selection.to ? selection.from : null;
	if (
		selection instanceof NodeSelection &&
		selection.node.isBlock &&
		isComponentBlock(selection.node) &&
		pos >= selection.from &&
		pos < selection.to
	)
		return selection.from;
	return null;
};

export const contextTarget = (
	state: EditorState,
	hit: ContextHit,
): ContextDecision => {
	if (hit.table) return { kind: "table" };
	if (hit.grip !== null) return { kind: "menu", pos: hit.grip };
	const at = hit.component ?? hit.inside;
	if (at === null) return NATIVE;
	const pos = selectedAt(state, at) ?? hit.component;
	return pos === null ? NATIVE : { kind: "menu", pos };
};
