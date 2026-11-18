import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { editTable, rowsOf } from "../src/chrome/tables";
import {
	columnStep,
	extendSteps,
	removableTrailing,
	resizeTable,
} from "../src/chrome/table-extend";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { byName, find } from "./doc-fixture";
import { bodyOf, load } from "./drop-fixture";

const TABLE = "| a | b |\n| - | - |\n| c | d |\n";

const resized = (body: string, axis: "row" | "column", steps: number) => {
	const { baseline, doc } = load(body);
	const state = EditorState.create({ doc });
	const tr = editTable(
		state,
		find(doc, byName("table")),
		resizeTable(axis, steps),
	);
	return tr && bodyOf(serializeDoc(tr.doc, baseline));
};

describe("dragging the table plus bars", () => {
	test("each 32px down adds a row and each 120px right adds a column", () => {
		const { doc } = load(TABLE);
		const table = doc.nodeAt(find(doc, byName("table")))!;
		expect(extendSteps(table, "row", 96)).toBe(3);
		expect(extendSteps(table, "row", 31)).toBe(0);
		expect(extendSteps(table, "column", 250)).toBe(2);
	});

	test("added rows and columns serialize in one table", () => {
		expect(resized(TABLE, "row", 3)).toBe(
			"| a | b |\n| - | - |\n| c | d |\n|   |   |\n|   |   |\n|   |   |\n",
		);
		expect(resized(TABLE, "column", 2)).toBe(
			"| a | b |   |   |\n| - | - | - | - |\n| c | d |   |   |\n",
		);
	});

	test("dragging back only removes empty trailing rows and columns", () => {
		const body =
			"| a | b |   |\n| - | - | - |\n| c | d |   |\n|   |   |   |\n|   |   |   |\n";
		const { doc } = load(body);
		const table = doc.nodeAt(find(doc, byName("table")))!;
		expect(removableTrailing(table, "row")).toBe(2);
		expect(removableTrailing(table, "column")).toBe(1);
		expect(extendSteps(table, "row", -200)).toBe(-2);
		expect(extendSteps(table, "column", -500)).toBe(-1);
		expect(resized(body, "row", -2)).toBe(
			"| a | b |   |\n| - | - | - |\n| c | d |   |\n",
		);
		const narrowed = resized(body, "column", -1)!;
		expect(narrowed.split("\n")[0]).toBe("| a | b |");
	});

	test("the header row and one body row always stay", () => {
		const { doc } = load("| a |\n| - |\n|   |\n");
		const table = doc.nodeAt(find(doc, byName("table")))!;
		expect(rowsOf(table)).toHaveLength(2);
		expect(extendSteps(table, "row", -64)).toBe(0);
		expect(extendSteps(table, "column", -240)).toBe(0);
	});
});

describe("the column step fits three columns in the room beside the table", () => {
	test("narrow room shortens the step, wide room keeps 120px", () => {
		expect(columnStep(280)).toBe(93);
		expect(columnStep(600)).toBe(120);
		expect(columnStep(30)).toBe(40);
	});
});
