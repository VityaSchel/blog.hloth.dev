import type { Command, EditorState, Transaction } from "prosemirror-state";
import type { MarkType } from "prosemirror-model";
import { toggleMark } from "prosemirror-commands";
import { schema } from "./mdx-doc/schema";
import { caretInCell, createTable } from "./chrome/tables";

export const markActive = (state: EditorState, type: MarkType): boolean => {
	const { from, $from, to, empty } = state.selection;
	return empty
		? Boolean(type.isInSet(state.storedMarks ?? $from.marks()))
		: state.doc.rangeHasMark(from, to, type);
};

const linkExtent = (state: EditorState) => {
	const { $from } = state.selection;
	const mark = schema.marks.link.isInSet($from.marks());
	if (!mark) return null;
	const runs: { from: number; to: number }[] = [];
	$from.parent.forEach((child, offset) => {
		const at = $from.start() + offset;
		const last = runs.at(-1);
		if (!mark.isInSet(child.marks)) return;
		if (last?.to === at) last.to = at + child.nodeSize;
		else runs.push({ from: at, to: at + child.nodeSize });
	});
	return (
		runs.find((run) => run.from <= $from.pos && $from.pos <= run.to) ?? null
	);
};

const linkTarget = (state: EditorState) => {
	const { from, to, empty } = state.selection;
	return empty ? linkExtent(state) : { from, to };
};

export const linkInSelection = (state: EditorState): string | undefined => {
	const { from, to, empty, $from } = state.selection;
	if (empty)
		return $from.marks().find((mark) => mark.type === schema.marks.link)?.attrs
			.url as string | undefined;
	let url: string | undefined;
	state.doc.nodesBetween(from, to, (node) => {
		const mark = schema.marks.link.isInSet(node.marks);
		if (mark && url === undefined) url = mark.attrs.url as string;
	});
	return url;
};

export const setLink =
	(url: string): Command =>
	(state, dispatch) => {
		const target = linkTarget(state);
		if (!target) return false;
		const { from, to } = target;
		const tr = state.tr.removeMark(from, to, schema.marks.link);
		if (url)
			tr.addMark(from, to, schema.marks.link.create({ url, title: null }));
		dispatch?.(tr);
		return true;
	};

const insertedTable = (tr: Transaction, from: number, to: number) => {
	let found: number | null = null;
	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (found === null && node.type === schema.nodes.table && pos >= from)
			found = pos;
		return found === null;
	});
	return found;
};

export const insertTable: Command = (state, dispatch) => {
	if (!dispatch) return true;
	const tr = state.tr.replaceSelectionWith(createTable(3, 3));
	const from = tr.mapping.map(state.selection.from, -1);
	const to = tr.mapping.map(state.selection.to, 1);
	const pos = insertedTable(tr, from, to);
	dispatch(pos === null ? tr : caretInCell(tr, pos, 0, 0, false));
	return true;
};

export const insertThematicBreak: Command = (state, dispatch) => {
	dispatch?.(
		state.tr.replaceSelectionWith(schema.nodes.thematicBreak.create()),
	);
	return true;
};

export const inlineCommands = {
	strong: toggleMark(schema.marks.strong),
	emphasis: toggleMark(schema.marks.emphasis),
	strikethrough: toggleMark(schema.marks.strikethrough),
} satisfies Record<string, Command>;
