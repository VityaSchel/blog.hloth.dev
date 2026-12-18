import type { EditorView } from "prosemirror-view";
import { NodeSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { specForNode } from "../mdx-doc/schema";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { emojiTargetKey } from "../plugins/click";
import { inCodeBlock } from "./convert-steps";
import { isItemSelection } from "../media/item-selection";
import { isBlockSelection } from "../plugins/block-selection";
import { selectedMarkRun, type MarkRun } from "./mark-anchor";
import {
	frameBox,
	nodeRect,
	relativeRect,
	unionRect,
	type Rect,
} from "./geometry";

export { gutterLeft, type HoverAnchor } from "./hover";
export {
	anchorAt,
	anchorAtCaret,
	remeasure,
	revealBlock,
} from "./caret-anchor";

type BlockAnchor = { pos: number; node: PmNode; rect: Rect };
export type ComponentAnchor = BlockAnchor & {
	spec: ComponentSpec;
	selected: boolean;
	run?: MarkRun;
};
export type EmojiAnchor = { pos: number; icon: string; rect: Rect };

export const textAnchor = (view: EditorView): Rect | null => {
	const { selection } = view.state;
	if (
		selection.empty ||
		selection instanceof NodeSelection ||
		isBlockSelection(selection) ||
		isItemSelection(selection) ||
		inCodeBlock(selection)
	)
		return null;
	const frame = frameBox(view);
	const start = relativeRect(view.coordsAtPos(selection.from), frame);
	const end = relativeRect(view.coordsAtPos(selection.to, -1), frame);
	return unionRect(start, end);
};

export const caretAnchor = (view: EditorView, pos: number): Rect => {
	const frame = frameBox(view);
	return relativeRect(view.coordsAtPos(pos), frame);
};

export const componentAnchor = (view: EditorView): ComponentAnchor | null => {
	const { selection } = view.state;
	if (isItemSelection(selection)) return null;
	const frame = frameBox(view);
	if (selection instanceof NodeSelection) {
		const spec = specForNode(selection.node.type.name);
		const rect = spec && nodeRect(view, selection.from, frame);
		return spec && rect
			? {
					pos: selection.from,
					node: selection.node,
					spec,
					rect,
					selected: true,
				}
			: null;
	}
	const { $from } = selection;
	const marked = selectedMarkRun(view);
	if (marked)
		return {
			...marked,
			pos: marked.run.from,
			node: $from.parent,
			selected: true,
		};
	for (let depth = $from.depth; depth > 0; depth -= 1) {
		const node = $from.node(depth);
		const spec = specForNode(node.type.name);
		if (!spec) continue;
		const pos = $from.before(depth);
		const rect = nodeRect(view, pos, frame);
		return rect ? { pos, node, spec, rect, selected: false } : null;
	}
	return null;
};

export const emojiAnchor = (view: EditorView): EmojiAnchor | null => {
	const target = emojiTargetKey.getState(view.state);
	if (!target) return null;
	const rect = nodeRect(view, target.pos, frameBox(view));
	return rect ? { ...target, rect } : null;
};
