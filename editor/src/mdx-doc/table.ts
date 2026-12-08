import type { Fragment, Node as PmNode } from "prosemirror-model";
import type { Table } from "mdast";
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
	header = true,
) => {
	const body = header ? rows.slice(1) : rows;
	const sections = header
		? [tableHead.create(null, rowOf(rows[0] ?? [], align, true))]
		: [];
	if (body.length)
		sections.push(
			tableBody.create(
				null,
				body.map((cells) => rowOf(cells, align, false)),
			),
		);
	return table.create({ ...attrs, align }, sections);
};

export const hasHeader = (node: PmNode) => node.firstChild?.type === tableHead;

export const isHeadless = (node: Table) =>
	node.children.length > 1 &&
	node.children[0].children.every((cell) => cell.children.length === 0);

export const rowsOf = (node: PmNode) => {
	const rows: PmNode[] = [];
	node.forEach((section) => section.forEach((row) => rows.push(row)));
	return rows;
};

export const columnCount = (node: PmNode) =>
	Math.max(
		(node.attrs.align as Align[]).length,
		node.firstChild?.firstChild?.childCount ?? 0,
	);
