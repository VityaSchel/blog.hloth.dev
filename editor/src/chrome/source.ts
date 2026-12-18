import { type Command, type EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";

export const isOpaqueBlock = (node: PmNode | null | undefined) =>
	node?.type.name === "unknownBlock";

export const blockSource = (state: EditorState, pos: number): string => {
	const node = state.doc.nodeAt(pos);
	return typeof node?.attrs.value === "string" ? node.attrs.value : "";
};

export const setBlockSource =
	(pos: number, source: string): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!node || node.attrs.value === source) return false;
		dispatch?.(
			state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, value: source }),
		);
		return true;
	};
