import type { Fragment, Node as PmNode } from "prosemirror-model";
import { schema } from "./schema";

export type Align = "left" | "center" | "right" | null;
type CellContent = Fragment | readonly PmNode[];

const { table, tableHead, tableBody, tableRow, tableCell } = schema.nodes;

const rowOf = (cells: CellContent[], align: Align[], header: boolean) =>
	tableRow.create(
		null,
		cells.map((content, index) =>
			tableCell.create({ header, align: align[index] ?? null }, content),
		),
	);

export const buildTable = (
	attrs: Record<string, unknown>,
	align: Align[],
	rows: CellContent[][],
) => {
	const [head, ...body] = rows;
	const sections = [tableHead.create(null, rowOf(head ?? [], align, true))];
	if (body.length)
		sections.push(
			tableBody.create(
				null,
				body.map((cells) => rowOf(cells, align, false)),
			),
		);
	return table.create({ ...attrs, align }, sections);
};

export const rowsOf = (node: PmNode) => {
	const rows: PmNode[] = [];
	node.forEach((section) => section.forEach((row) => rows.push(row)));
	return rows;
};
