import { afterEach, describe, expect, test } from "bun:test";
import { DOMParser } from "prosemirror-model";
import { undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import {
	editTable,
	hasHeader,
	rowsOf,
	setHeaderRow,
} from "../src/chrome/tables";
import { byName, find } from "./doc-fixture";
import {
	caretIn,
	destroyViews,
	HEADLESS,
	headerCells,
	mount,
	NAMED,
} from "./table-header-fixture";

afterEach(destroyViews);

describe("reading tables", () => {
	test("an all-empty header row with body rows reads as a headless table", () => {
		const { node, view } = mount(HEADLESS);
		expect(hasHeader(node())).toBe(false);
		expect(rowsOf(node())).toHaveLength(3);
		expect(headerCells(node())).toBe(0);
		const table = view.dom.querySelector("table")!;
		expect(table.querySelector("thead, th")).toBeNull();
		expect(table.rows[0].textContent).toBe("AB");
	});

	test("any header text, or no body row, keeps the header row", () => {
		for (const source of [
			NAMED,
			"|   | B |\n| - | - |\n| c | d |\n",
			"| &nbsp; |   |\n| - | - |\n| c | d |\n",
			"|   |   |\n| - | - |\n",
		]) {
			const { node, view } = mount(source);
			expect(hasHeader(node())).toBe(true);
			expect(view.dom.querySelector("thead")).not.toBeNull();
		}
	});

	test("untouched headless tables keep their exact bytes", () => {
		const loose = "|    |  |\n| --- | --- |\n| a | b |\n";
		for (const source of [HEADLESS, loose])
			expect(mount(source).bytes()).toBe(source);
	});

	test("an edited headless table writes an empty header row back", () => {
		const { view, bytes } = mount("|  |  |\n| --- | --- |\n| a | b |\n");
		caretIn(view, "b");
		view.dispatch(view.state.tr.insertText("x"));
		expect(bytes()).toBe("|   |    |\n| - | -- |\n| a | bx |\n");
	});

	test("an HTML table without thead pastes as a headless table", () => {
		const element = document.createElement("div");
		element.innerHTML =
			"<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>";
		const doc = DOMParser.fromSchema(schema).parse(element);
		const table = doc.nodeAt(find(doc, byName("table")))!;
		expect(hasHeader(table)).toBe(false);
		expect(rowsOf(table)).toHaveLength(1);
	});
});

describe("the Header row switch", () => {
	test("off moves the header into the body and writes an empty header row", () => {
		const { node, bytes, toggle } = mount(NAMED);
		expect(toggle()).toBe(true);
		expect(hasHeader(node())).toBe(false);
		expect(bytes()).toBe(HEADLESS);
	});

	test("on promotes the first body row back to the header", () => {
		const { node, bytes, toggle } = mount(HEADLESS);
		expect(toggle()).toBe(true);
		expect(hasHeader(node())).toBe(true);
		expect(bytes()).toBe(NAMED);
	});

	test("each toggle is one undo step with exact bytes", () => {
		const { view, bytes, toggle } = mount(NAMED);
		toggle();
		toggle();
		expect(bytes()).toBe(NAMED);
		undo(view.state, view.dispatch);
		expect(bytes()).toBe(HEADLESS);
		undo(view.state, view.dispatch);
		expect(bytes()).toBe(NAMED);
		expect(undo(view.state, view.dispatch)).toBe(false);
	});

	test("a one-row table goes headless with that row as its body and back", () => {
		const { node, bytes, toggle } = mount("| A | B |\n| - | - |\n");
		toggle();
		expect(bytes()).toBe("|   |   |\n| - | - |\n| A | B |\n");
		expect(rowsOf(node())).toHaveLength(1);
		toggle();
		expect(bytes()).toBe("| A | B |\n| - | - |\n");
	});

	test("setting the state a table already has is not an edit", () => {
		const { view, at } = mount(NAMED);
		expect(editTable(view.state, at(), setHeaderRow(true))).toBeNull();
		expect(editTable(view.state, at(), setHeaderRow(false))).not.toBeNull();
	});
});
