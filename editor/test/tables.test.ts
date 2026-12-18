import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	alignColumn,
	cellAt,
	deleteColumn,
	deleteRow,
	editTable,
	insertColumn,
	insertRow,
	moveColumn,
	moveRow,
	shape,
	type TableEdit,
} from "../src/chrome/tables";
import { tableKeyDown } from "../src/chrome/table-keys";
import { byName, find } from "./doc-fixture";

const FRONT = '---\ntitle: "Tables"\n---\n\n';
const TABLE = "| A | B |\n| - | - |\n| c | d |\n| e | f |\n";
const SOURCE = `${FRONT}Before.\n\n${TABLE}\nAfter.\n`;

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((view) => view.destroy()));

const mount = (source = SOURCE) => {
	const baseline = createBaseline(source);
	const state = EditorState.create({ doc: docFromBaseline(baseline) });
	const view = new EditorView(document.createElement("div"), { state });
	views.push(view);
	return { view, baseline };
};

const caretIn = (view: EditorView, text: string, end = true) => {
	const cell = find(
		view.state.doc,
		(node) => node.type.name === "tableCell" && node.textContent === text,
	);
	const at = cell + 1 + (end ? view.state.doc.nodeAt(cell)!.content.size : 0);
	view.dispatch(
		view.state.tr.setSelection(TextSelection.create(view.state.doc, at)),
	);
};

const press = (view: EditorView, key: string, shiftKey = false) =>
	tableKeyDown(view, new KeyboardEvent("keydown", { key, shiftKey }));

const tableText = (doc: PmNode, baseline: ReturnType<typeof createBaseline>) =>
	serializeDoc(doc, baseline).split("Before.\n\n")[1].split("\nAfter.")[0];

const edited = (edit: TableEdit) => {
	const baseline = createBaseline(SOURCE);
	const state = EditorState.create({ doc: docFromBaseline(baseline) });
	const tr = editTable(state, find(state.doc, byName("table")), edit);
	return tr && tableText(tr.doc, baseline);
};

describe("table editing", () => {
	test("row and column edits rewrite only the table", () => {
		expect(edited(insertRow(1))).toBe(
			"| A | B |\n| - | - |\n|   |   |\n| c | d |\n| e | f |\n",
		);
		expect(edited(insertColumn(1))).toBe(
			"| A |   | B |\n| - | - | - |\n| c |   | d |\n| e |   | f |\n",
		);
		expect(edited(moveRow(2, 1))).toBe(
			"| A | B |\n| - | - |\n| e | f |\n| c | d |\n",
		);
		expect(edited(moveColumn(0, 1))).toBe(
			"| B | A |\n| - | - |\n| d | c |\n| f | e |\n",
		);
		expect(edited(deleteRow(1))).toBe("| A | B |\n| - | - |\n| e | f |\n");
		expect(edited(alignColumn(1, "center"))).toBe(
			"| A |  B  |\n| - | :-: |\n| c |  d  |\n| e |  f  |\n",
		);
	});

	test("the header row, the last body row and the last column stay", () => {
		expect(edited(deleteRow(0))).toBeNull();
		expect(edited(moveRow(1, 0))).toBeNull();
		const single = `${FRONT}Before.\n\n| A |\n| - |\n| c |\n\nAfter.\n`;
		const { view } = mount(single);
		const at = find(view.state.doc, byName("table"));
		expect(editTable(view.state, at, deleteRow(1))).toBeNull();
		expect(editTable(view.state, at, deleteColumn(0))).toBeNull();
	});

	test("Tab in the last cell appends a row with the caret in its first cell", () => {
		const { view, baseline } = mount();
		caretIn(view, "f");
		expect(press(view, "Tab")).toBe(true);
		expect(cellAt(view.state)).toMatchObject({ row: 3, column: 0 });
		expect(tableText(view.state.doc, baseline)).toBe(
			"| A | B |\n| - | - |\n| c | d |\n| e | f |\n|   |   |\n",
		);
		caretIn(view, "A");
		expect(press(view, "Tab", true)).toBe(true);
		expect(cellAt(view.state)).toMatchObject({ row: 0, column: 0 });
	});

	test("Enter moves down a column and appends a row from the last row", () => {
		const { view } = mount();
		caretIn(view, "B");
		press(view, "Enter");
		expect(cellAt(view.state)).toMatchObject({ row: 1, column: 1 });
		caretIn(view, "f");
		press(view, "Enter");
		expect(cellAt(view.state)).toMatchObject({ row: 3, column: 1 });
		expect(
			shape(view.state.doc.nodeAt(find(view.state.doc, byName("table")))!).rows,
		).toBe(4);
	});

	test("Backspace at a cell start and Delete at its end change nothing", () => {
		const { view } = mount();
		const before = view.state.doc;
		caretIn(view, "d", false);
		expect(press(view, "Backspace")).toBe(true);
		caretIn(view, "c");
		expect(press(view, "Delete")).toBe(true);
		expect(view.state.doc.eq(before)).toBe(true);
	});

	test("a pipe typed in a cell is saved escaped and reads back", () => {
		const { view, baseline } = mount();
		caretIn(view, "c");
		view.dispatch(view.state.tr.insertText("|x"));
		const file = serializeDoc(view.state.doc, baseline);
		expect(file).toContain("| c\\|x | d |");
		const again = docFromBaseline(createBaseline(file));
		expect(again.textContent).toContain("c|x");
	});
});

describe("table DOM", () => {
	test("renders the header row in thead with th and body rows in tbody", () => {
		const { view } = mount(`${FRONT}| A | B |\n| :- | -: |\n| c | d |\n`);
		const table = view.dom.querySelector("table")!;
		const shapeOf = (element: Element) =>
			Array.from(element.children).map((child) => child.tagName);
		expect(shapeOf(table)).toEqual(["THEAD", "TBODY"]);
		const cells = Array.from(table.querySelectorAll("th, td")).map(
			(cell) => `${cell.tagName}:${cell.getAttribute("align")}`,
		);
		expect(cells).toEqual(["TH:left", "TH:right", "TD:left", "TD:right"]);
	});

	test("a header-only table has no tbody", () => {
		const { view } = mount(`${FRONT}| A | B |\n| - | - |\n`);
		const table = view.dom.querySelector("table")!;
		expect(table.querySelector("tbody")).toBeNull();
		expect(table.querySelectorAll("thead th").length).toBe(2);
	});
});
