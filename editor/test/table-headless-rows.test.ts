import { afterEach, describe, expect, test } from "bun:test";
import {
	cellAt,
	deleteRow,
	editTable,
	insertRow,
	moveRow,
} from "../src/chrome/tables";
import { removableTrailing } from "../src/chrome/table-extend";
import {
	caretIn,
	destroyViews,
	HEADLESS,
	headerCells,
	mount,
	press,
} from "./table-header-fixture";

afterEach(destroyViews);

describe("headless tables have no hidden row to type into", () => {
	test("the first row is an ordinary row for inserts, moves and deletes", () => {
		const { view, at, bytes } = mount(HEADLESS);
		const apply = (tr: ReturnType<typeof editTable>) => view.dispatch(tr!);
		apply(editTable(view.state, at(), moveRow(0, 1)));
		expect(bytes()).toBe(
			"|     |    |\n| :-: | -: |\n|  c  |  d |\n|  A  |  B |\n|  e  |  f |\n",
		);
		apply(editTable(view.state, at(), insertRow(0)));
		expect(bytes().split("\n")[2]).toBe("|     |    |");
		apply(editTable(view.state, at(), deleteRow(0)));
		apply(editTable(view.state, at(), deleteRow(0)));
		apply(editTable(view.state, at(), deleteRow(0)));
		expect(editTable(view.state, at(), deleteRow(0))).toBeNull();
		expect(bytes()).toBe("|     |    |\n| :-: | -: |\n|  e  |  f |\n");
	});

	test("cells count rows from the first visible row", () => {
		const { view } = mount(HEADLESS);
		caretIn(view, "A");
		expect(cellAt(view.state)).toMatchObject({ row: 0, column: 0 });
		caretIn(view, "f");
		expect(cellAt(view.state)).toMatchObject({ row: 2, column: 1 });
	});

	test("arrows and Tab never reach a header cell", () => {
		const { view } = mount(HEADLESS);
		caretIn(view, "A");
		expect(press(view, "Tab", true)).toBe(true);
		expect(cellAt(view.state)).toMatchObject({ row: 0, column: 0 });
		caretIn(view, "B");
		press(view, "ArrowUp");
		expect(cellAt(view.state)).toBeNull();
		expect(view.state.selection.$from.parent.textContent).toBe("Before.");
		caretIn(view, "f");
		press(view, "Tab");
		expect(cellAt(view.state)).toMatchObject({ row: 3, column: 0 });
		expect(headerCells(view.state.doc)).toBe(0);
	});

	test("dragging the row bar back keeps one row", () => {
		const { node } = mount("|   |\n| - |\n| a |\n|   |\n|   |\n");
		expect(removableTrailing(node(), "row")).toBe(2);
		const { node: single } = mount("|   |\n| - |\n|   |\n");
		expect(removableTrailing(single(), "row")).toBe(0);
	});
});
