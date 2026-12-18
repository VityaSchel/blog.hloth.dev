import { expect, test } from "@playwright/test";
import {
	caretToLineEdge,
	settleFrames,
	syncSelection,
	waitForSaved,
} from "../helpers/editor";
import { readRealPost, realSource, resetRealPost } from "../helpers/real-post";
import { countSaves } from "../helpers/save-count";
import {
	caretBlock,
	caretCell,
	caretInto,
	cell,
	editorGrid,
	openRealTable,
	besideTable,
	expectPageGrid,
	hoverTable,
	savedTable,
	tableSource,
} from "../helpers/table-edit";
import {
	REACH_SIDES,
	clickTableHandle,
	hitReach,
	hoverCell,
	openMenu,
	rowGripMenus,
	tableEdge,
} from "../helpers/table-reach";
import { narrowTableTests } from "../helpers/table-narrow";
import { settleSaves } from "../helpers/settle";

test.use({ viewport: { width: 1280, height: 1600 } });
narrowTableTests();

test.describe("real post · table editing", () => {
	test.beforeEach(async ({ page }) => {
		await openRealTable(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("Tab and Enter walk the cells and append rows", async ({ page }) => {
		const last = (await editorGrid(page)).length - 1;
		await caretInto(page, cell(page, last, 2));
		await page.keyboard.press("Tab");
		expect(await caretCell(page)).toEqual({ row: last + 1, column: 0 });
		await page.keyboard.type("Zt");
		await caretInto(page, cell(page, 0, 0));
		await page.keyboard.press("Shift+Tab");
		expect(await caretCell(page)).toEqual({ row: 0, column: 0 });
		await caretInto(page, cell(page, 0, 1));
		await page.keyboard.press("Enter");
		expect(await caretCell(page)).toEqual({ row: 1, column: 1 });
		await caretInto(page, cell(page, last + 1, 1));
		await page.keyboard.press("Enter");
		expect(await caretCell(page)).toEqual({ row: last + 2, column: 1 });
		await page.keyboard.type("Ze");
		expect(await savedTable(page)).toMatch(
			/\n\| Zt +\| +\| +\|\n\| +\| Ze +\| +\|$/,
		);
		await expectPageGrid(page);
	});

	test("arrows leave the table and edge deletes keep it", async ({ page }) => {
		await caretInto(page, cell(page, 0, 1));
		await page.keyboard.press("ArrowUp");
		expect(await caretCell(page)).toBeNull();
		expect(await caretBlock(page)).toBe(await besideTable(page, -1));
		const original = tableSource(await realSource());
		const last = (await editorGrid(page)).length - 1;
		await caretInto(page, cell(page, last, 0));
		await page.keyboard.press("ArrowDown");
		expect(await caretCell(page)).toBeNull();
		expect(await caretBlock(page)).toBe(await besideTable(page, 1));
		await caretInto(page, cell(page, 1, 1));
		await page.keyboard.press("Delete");
		await caretToLineEdge(page, "start");
		await page.keyboard.press("Backspace");
		await settleFrames(page);
		expect(await savedTable(page)).toBe(original);
	});

	test("the + bars append a row and a column", async ({ page }) => {
		const rows = (await editorGrid(page)).length;
		await waitForSaved(page);
		const click = async (name: "Add row" | "Add column") => {
			await hoverTable(page);
			const saves = await countSaves(page);
			await page.getByRole("button", { name }).click();
			await settleSaves(page);
			saves.stop();
			return { posts: saves.posts(), writes: saves.writes() };
		};
		expect(await click("Add row")).toEqual({ posts: 1, writes: 1 });
		expect(await caretCell(page)).toEqual({ row: rows, column: 0 });
		await page.keyboard.type("Zr");
		await waitForSaved(page);
		expect(await click("Add column")).toEqual({ posts: 1, writes: 1 });
		expect(await caretCell(page)).toEqual({ row: 0, column: 3 });
		await page.keyboard.type("Zc");
		const saved = await savedTable(page);
		expect(saved.split("\n")[0]).toMatch(/\| Zc +\|$/);
		expect(saved.split("\n")).toHaveLength(rows + 2);
		await expectPageGrid(page);
	});

	test("row and column menus rewrite only the table", async ({ page }) => {
		const before = await readRealPost();
		await caretInto(page, cell(page, 0, 0));
		await hoverCell(page, 0, 0);
		let menu = await openMenu(page, "Row actions");
		await expect(
			menu.getByRole("menuitem", { name: "Delete row" }),
		).toBeDisabled();
		await expect(
			menu.getByRole("menuitem", { name: "Move up" }),
		).toBeDisabled();
		await menu.getByRole("menuitem", { name: "Insert below" }).click();
		await page.keyboard.type("Zb");
		await hoverCell(page, 1, 0);
		menu = await openMenu(page, "Row actions");
		await menu.getByRole("menuitem", { name: "Move down" }).click();
		expect((await editorGrid(page)).slice(0, 3).map((row) => row[0])).toEqual([
			"Italics",
			"italics",
			"Zb",
		]);
		await hoverCell(page, 0, 1);
		menu = await openMenu(page, "Column actions");
		await menu.getByRole("menuitemradio", { name: "Align center" }).click();
		await hoverCell(page, 0, 1);
		menu = await openMenu(page, "Column actions");
		await menu.getByRole("menuitem", { name: "Move left" }).click();
		const saved = await savedTable(page);
		expect(saved.split("\n")[0]).toMatch(/^\| +Bold +\| Italics/);
		expect(saved.split("\n")[1]).toMatch(/^\| :-+: \|/);
		const outside = (file: string) => file.replace(tableSource(file), "");
		expect(outside(await readRealPost())).toBe(outside(before));
		await expectPageGrid(page);
	});

	test("grips and + bars take clicks 5px outside their painted box", async ({
		page,
	}) => {
		await hoverTable(page);
		await hoverCell(page, 1, 1);
		for (const [name, expected] of Object.entries(REACH_SIDES)) {
			const report = await hitReach(page.getByRole("button", { name }), 5);
			console.log(`[table-hit] ${name} ${JSON.stringify(report)}`);
			expect(Math.min(...report.area), name).toBeGreaterThanOrEqual(24);
			expect(report.hits, name).toMatchObject(expected);
		}
		const menus = await rowGripMenus(page);
		expect(menus).toEqual(menus.map(() => "Row actions"));
		const handle = await clickTableHandle(page);
		console.log(`[table-handle] ${JSON.stringify(handle)}`);
		expect(handle).toMatchObject({ menu: 1, type: "table" });
		expect(handle.gap).toBeGreaterThan(0);
	});

	test("edge clicks stay in cells, outside hit bars", async ({ page }) => {
		const grid = await editorGrid(page);
		for (const side of ["bottom", "right"] as const) {
			const edge = await tableEdge(page, side);
			console.log(`[table-edge] ${side} ${JSON.stringify(edge)}`);
			const bar = side === "bottom" ? "Add row" : "Add column";
			expect(edge.owners).toEqual({ inside: "table", outside: bar });
			expect(edge.reach[0]).toBeGreaterThanOrEqual(0);
			await page.mouse.click(edge.inside.x, edge.inside.y);
			await syncSelection(page);
			expect(await caretCell(page)).toEqual(edge.cell);
			expect(await editorGrid(page)).toEqual(grid);
		}
	});

	test("a typed pipe stays a literal pipe in its cell", async ({ page }) => {
		await caretInto(page, cell(page, 0, 1));
		await page.keyboard.type(" a|b");
		expect(await savedTable(page)).toContain("| Bold a\\|b |");
		await expectPageGrid(page);
		expect((await editorGrid(page))[0][1]).toBe("Bold a|b");
	});
});
