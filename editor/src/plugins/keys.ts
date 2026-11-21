import {
	chainCommands,
	joinBackward,
	joinForward,
	selectNodeBackward,
	selectNodeForward,
	deleteSelection,
} from "prosemirror-commands";
import {
	liftListItem,
	sinkListItem,
	splitListItem,
} from "prosemirror-schema-list";
import {
	NodeSelection,
	TextSelection,
	type Command,
	type EditorState,
	type Selection,
} from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { isComponentBlock, schema } from "../mdx-doc/schema";
import { markedTextblock } from "./component-marks";
import { keymapFor } from "../commands/registry";
import { platform } from "../commands/platform";
import {
	caretAtEdge,
	collapseTextSelection,
	exitCaption,
	keepTab,
	openBlockMenu,
	openSettings,
} from "./key-exits";
import { selectAllStep, selectCaretBlock } from "./block-selection-keys";
import { nodeEscape } from "./node-typing";

const blank = (node: PmNode) => node.isTextblock && node.content.size === 0;

const neighbourSelection = (
	state: EditorState,
	node: PmNode,
	pos: number,
	fromComponent: boolean,
): Selection | null => {
	if (isComponentBlock(node)) return NodeSelection.create(state.doc, pos);
	const range = markedTextblock(state.doc, node, pos + 1);
	if (range) return TextSelection.create(state.doc, range.from, range.to);
	return fromComponent && !blank(node) && NodeSelection.isSelectable(node)
		? NodeSelection.create(state.doc, pos)
		: null;
};

const selectComponentBeside =
	(direction: -1 | 1): Command =>
	(state, dispatch, view) => {
		const { $from } = state.selection;
		if (
			!caretAtEdge(state.selection, direction) ||
			!$from.parent.isTextblock ||
			$from.depth === 0
		)
			return false;
		if (view && !view.endOfTextblock(direction < 0 ? "backward" : "forward"))
			return false;
		const index = $from.index($from.depth - 1);
		const sibling = $from.node($from.depth - 1).maybeChild(index + direction);
		if (!sibling || (blank($from.parent) && !isComponentBlock(sibling)))
			return false;
		const pos =
			direction < 0 ? $from.before() - sibling.nodeSize : $from.after();
		if (blank($from.parent)) {
			const tr = state.tr.delete($from.before(), $from.after());
			const at = direction < 0 ? pos : $from.before();
			dispatch?.(
				tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView(),
			);
			return true;
		}
		const inComponent =
			markedTextblock(state.doc, $from.parent, $from.start()) !== null;
		const selection = neighbourSelection(state, sibling, pos, inComponent);
		if (!selection) return false;
		dispatch?.(state.tr.setSelection(selection).scrollIntoView());
		return true;
	};

const slotDepth = (state: EditorState, direction: -1 | 1): number | null => {
	const { $from } = state.selection;
	const depth = $from.depth - 1;
	const node = $from.node(depth);
	const edge = direction < 0 ? 0 : node.childCount - 1;
	return depth > 0 && isComponentBlock(node) && $from.index(depth) === edge
		? depth
		: null;
};

const leaveSlot =
	(direction: -1 | 1): Command =>
	(state, dispatch) => {
		const { $from } = state.selection;
		if (!$from.parent.isTextblock || !caretAtEdge(state.selection, direction))
			return false;
		const depth = slotDepth(state, direction);
		if (depth === null) return false;
		const component = direction < 0 ? $from.before(depth) : $from.after(depth);
		const neighbour = state.doc.nodeAt(component);
		if (direction > 0 && (!neighbour || !isComponentBlock(neighbour)))
			return true;
		dispatch?.(
			state.tr
				.setSelection(NodeSelection.create(state.doc, component))
				.scrollIntoView(),
		);
		return true;
	};

const withCarouselItemKeys = (keys: Record<string, Command>) => {
	const merged = { ...keys };
	for (const [chord, run] of Object.entries(
		keymapFor("carousel-item", platform),
	))
		merged[chord] = merged[chord] ? chainCommands(run, merged[chord]) : run;
	return merged;
};

export const structuralKeys: Record<string, Command> = withCarouselItemKeys({
	Escape: chainCommands(nodeEscape, collapseTextSelection, selectCaretBlock),
	"Mod-a": selectAllStep,
	"Mod-/": openBlockMenu,
	Enter: chainCommands(
		openSettings,
		exitCaption,
		splitListItem(schema.nodes.listItem),
	),
	Tab: chainCommands(
		openSettings,
		sinkListItem(schema.nodes.listItem),
		keepTab,
	),
	"Shift-Tab": chainCommands(liftListItem(schema.nodes.listItem), keepTab),
	Backspace: chainCommands(
		deleteSelection,
		selectComponentBeside(-1),
		leaveSlot(-1),
		joinBackward,
		selectNodeBackward,
	),
	Delete: chainCommands(
		deleteSelection,
		selectComponentBeside(1),
		leaveSlot(1),
		joinForward,
		selectNodeForward,
	),
});
