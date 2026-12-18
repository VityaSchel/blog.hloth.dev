import type { Node as PmNode } from "prosemirror-model";
import { rowsOf } from "../mdx-doc/table";
import type { EditorState } from "prosemirror-state";
import { schema } from "../mdx-doc/schema";

export type CellAt = {
	table: number;
	node: PmNode;
	row: number;
	column: number;
	cell: number;
};

const { tableCell } = schema.nodes;

export const shape = (node: PmNode) => {
	const rows = rowsOf(node);
	return { rows: rows.length, columns: rows[0]?.childCount ?? 0 };
};

const rowsBefore = (node: PmNode, section: number) => {
	let count = 0;
	for (let index = 0; index < section; index += 1)
		count += node.child(index).childCount;
	return count;
};

export const cellAt = (state: EditorState): CellAt | null => {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 3; depth -= 1)
		if ($from.node(depth).type === tableCell) {
			const node = $from.node(depth - 3);
			return {
				table: $from.before(depth - 3),
				node,
				row: rowsBefore(node, $from.index(depth - 3)) + $from.index(depth - 2),
				column: $from.index(depth - 1),
				cell: $from.before(depth),
			};
		}
	return null;
};

export const cellPos = (
	node: PmNode,
	start: number,
	row: number,
	col: number,
) => {
	let pos = start + 1;
	let index = row;
	let section = 0;
	while (
		section < node.childCount - 1 &&
		index >= node.child(section).childCount
	) {
		index -= node.child(section).childCount;
		pos += node.child(section).nodeSize;
		section += 1;
	}
	const rows = node.child(section);
	pos += 1;
	for (let before = 0; before < index; before += 1)
		pos += rows.child(before).nodeSize;
	pos += 1;
	const cells = rows.child(index);
	for (let before = 0; before < col; before += 1)
		pos += cells.child(before).nodeSize;
	return pos;
};
