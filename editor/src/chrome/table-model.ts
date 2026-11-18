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

export const cellAt = (state: EditorState): CellAt | null => {
	const { $from } = state.selection;
	for (let depth = $from.depth; depth > 3; depth -= 1)
		if ($from.node(depth).type === tableCell) {
			const inBody = $from.index(depth - 3) > 0;
			return {
				table: $from.before(depth - 3),
				node: $from.node(depth - 3),
				row: inBody ? 1 + $from.index(depth - 2) : 0,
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
	const head = node.child(0);
	let pos = start + 2;
	if (row > 0) {
		pos += head.nodeSize;
		const body = node.child(1);
		for (let index = 0; index < row - 1; index += 1)
			pos += body.child(index).nodeSize;
	}
	pos += 1;
	const cells = rowsOf(node)[row];
	for (let index = 0; index < col; index += 1)
		pos += cells.child(index).nodeSize;
	return pos;
};
