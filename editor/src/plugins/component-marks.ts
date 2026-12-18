import { NodeSelection, type EditorState } from "prosemirror-state";
import type { Mark, Node as PmNode } from "prosemirror-model";

export type Range = { from: number; to: number };

export const isComponentMark = (mark: Mark) =>
	mark.type.name === "jsx" && /^[A-Z]/.test(String(mark.attrs.name));

export const componentMarkRange = (
	doc: PmNode,
	pos: number,
	name?: string,
): Range | null => {
	const $pos = doc.resolve(pos);
	if (!$pos.parent.isTextblock) return null;
	const start = $pos.start();
	const spans: (Range & { mark: Mark | undefined })[] = [];
	$pos.parent.forEach((child, offset) =>
		spans.push({
			from: start + offset,
			to: start + offset + child.nodeSize,
			mark: child.marks.find(
				(mark) => isComponentMark(mark) && (!name || mark.attrs.name === name),
			),
		}),
	);
	let first = spans.findIndex((span) => span.to > pos && span.mark);
	const mark = spans[first]?.mark;
	if (!mark) return null;
	let last = first;
	while (first > 0 && spans[first - 1].mark?.eq(mark)) first -= 1;
	while (last + 1 < spans.length && spans[last + 1].mark?.eq(mark)) last += 1;
	return { from: spans[first].from, to: spans[last].to };
};

export const markedTextblock = (
	doc: PmNode,
	node: PmNode,
	start: number,
): Range | null => {
	if (!node.isTextblock || node.content.size === 0) return null;
	const range = componentMarkRange(doc, start);
	return range?.from === start && range.to === start + node.content.size
		? range
		: null;
};

export const wholeComponentRange = (state: EditorState): Range | null => {
	const { selection } = state;
	if (selection.empty || selection instanceof NodeSelection) return null;
	const range = componentMarkRange(state.doc, selection.from);
	return range && range.from === selection.from && range.to === selection.to
		? range
		: null;
};
