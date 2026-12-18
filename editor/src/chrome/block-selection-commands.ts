import {
	EditorState,
	NodeSelection,
	Selection,
	TextSelection,
	type Command,
	type Transaction,
} from "prosemirror-state";
import { liftListItem, sinkListItem } from "prosemirror-schema-list";
import { schema } from "../mdx-doc/schema";
import {
	BlockSelection,
	caretAfterBlocks,
	coversBlock,
	isBlockSelection,
	keepReturn,
} from "../plugins/block-selection";
import { allBlocks, rangeBetween } from "../plugins/block-selection-range";
import { returnCaret } from "./block-mode-exit";
import { moveUnit } from "./move-unit";

const blockCommand =
	(
		run: (
			selection: BlockSelection,
			state: EditorState,
		) => Transaction | Selection | null,
	): Command =>
	(state, dispatch) => {
		const { selection } = state;
		if (!isBlockSelection(selection)) return false;
		const result = run(selection, state);
		if (!result) return false;
		const tr =
			result instanceof Selection ? state.tr.setSelection(result) : result;
		dispatch?.(tr.scrollIntoView());
		return true;
	};

const reselect = (tr: Transaction, selection: BlockSelection) => {
	const range = rangeBetween(
		tr.doc,
		tr.mapping.map(selection.from, 1),
		tr.mapping.map(selection.to, -1),
	);
	const next =
		range && BlockSelection.create(tr.doc, range, selection.headFirst);
	return next
		? tr.setSelection(
				keepReturn(next, selection, (pos) => tr.mapping.map(pos))!,
			)
		: tr;
};

export const forSelection =
	(group: Command, single: (pos?: number) => Command) =>
	(pos?: number): Command =>
	(state, dispatch, view) =>
		pos !== undefined && coversBlock(state.selection, pos)
			? group(state, dispatch, view)
			: single(pos)(state, dispatch, view);

export const deleteBlocks = blockCommand((_selection, state) =>
	state.tr.deleteSelection(),
);

export const clearBlocks = blockCommand((selection) => returnCaret(selection));

export const enterBlocks = blockCommand((selection, state) => {
	const [only, ...rest] = selection.blocks;
	if (
		only &&
		!rest.length &&
		!only.node.isTextblock &&
		only.node.type !== schema.nodes.listItem &&
		NodeSelection.isSelectable(only.node)
	)
		return NodeSelection.create(state.doc, only.pos);
	return caretAfterBlocks(state.doc, selection.to);
});

export const caretAtEdge = (direction: -1 | 1) =>
	blockCommand(({ from, to }, state) =>
		Selection.near(state.doc.resolve(direction < 0 ? from : to), -direction),
	);

export const selectAllBlocks: Command = (state, dispatch) => {
	const range = allBlocks(state.doc);
	if (!range) return false;
	const { selection } = state;
	const returnTo = isBlockSelection(selection)
		? selection.returnTo
		: selection.head;
	if (selection.from !== range.from || selection.to !== range.to)
		dispatch?.(
			state.tr.setSelection(
				BlockSelection.create(state.doc, range, false, returnTo),
			),
		);
	return true;
};

export const moveBlocks = (direction: -1 | 1) =>
	blockCommand((selection, state) => {
		if (typeof moveUnit(state) !== "object") return null;
		const { from, to, $from, $to } = selection;
		const sibling = direction < 0 ? $from.nodeBefore : $to.nodeAfter;
		if (!sibling || sibling.type === schema.nodes.footnotes) return null;
		const content = state.doc.slice(from, to).content;
		const tr = state.tr;
		const at = direction < 0 ? from - sibling.nodeSize : to + sibling.nodeSize;
		if (direction < 0) tr.delete(from, to).insert(at, content);
		else tr.insert(at, content).delete(from, to);
		const start = direction < 0 ? at : at - content.size;
		const range = { from: start, to: start + content.size };
		const back = selection.returnTo;
		const inside = back !== null && back >= from && back <= to;
		const returnTo = inside
			? back - from + start
			: back && tr.mapping.map(back);
		return tr.setSelection(
			BlockSelection.create(tr.doc, range, selection.headFirst, returnTo),
		);
	});

export const duplicateBlocks = blockCommand((selection, state) => {
	const { from, to } = selection;
	const content = state.doc.slice(from, to).content;
	const tr = state.tr.insert(to, content);
	const range = { from: to, to: to + content.size };
	return tr.setSelection(BlockSelection.create(tr.doc, range));
});

export const indentBlocks = (direction: -1 | 1): Command => {
	const shift = (direction < 0 ? liftListItem : sinkListItem)(
		schema.nodes.listItem,
	);
	return (state, dispatch) => {
		if (!isBlockSelection(state.selection)) return false;
		shift(state, dispatch);
		return true;
	};
};

const CONTAINERS = new Set(["list", "listItem", "blockquote"]);

type Unit = { from: number; to: number };

const joined = (units: Unit[]) =>
	units.reduce<Unit[]>((runs, unit) => {
		const last = runs.at(-1);
		if (last?.to === unit.from) last.to = unit.to;
		else runs.push({ ...unit });
		return runs;
	}, []);

const unitsOf = (selection: BlockSelection): Unit[] => {
	const blocks = selection.blocks;
	const span = (list: typeof blocks) =>
		list.map(({ pos, node }) => ({ from: pos, to: pos + node.nodeSize }));
	const text = blocks.filter(({ node }) => node.isTextblock);
	if (text.length) return joined(span(text));
	const held = blocks.filter(({ node }) => CONTAINERS.has(node.type.name));
	const items = held.every(({ node }) => node.type.name === "listItem");
	return items ? joined(span(held)) : span(held);
};

const textIn = (doc: EditorState["doc"], { from, to }: Unit) => {
	const start = Selection.findFrom(doc.resolve(from), 1, true);
	const end = Selection.findFrom(doc.resolve(to), -1, true);
	return start && end && start.from <= end.to && end.to <= to
		? TextSelection.create(doc, start.from, end.to)
		: null;
};

export const turnSelectedInto =
	(command: Command): Command =>
	(state, dispatch, view) => {
		const { selection } = state;
		if (!isBlockSelection(selection)) return command(state, dispatch, view);
		const tr = state.tr;
		let changed = false;
		for (const unit of unitsOf(selection).reverse()) {
			const span = textIn(tr.doc, unit);
			if (!span) continue;
			const inner = EditorState.create({ doc: tr.doc, selection: span });
			command(
				inner,
				(converted) => {
					for (const step of converted.steps) tr.step(step);
					changed = true;
				},
				view,
			);
		}
		if (!changed) return false;
		dispatch?.(reselect(tr, selection).scrollIntoView());
		return true;
	};
