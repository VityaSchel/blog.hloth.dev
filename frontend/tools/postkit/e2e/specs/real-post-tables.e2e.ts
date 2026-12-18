import { expect, test, type Page } from "@playwright/test";
import {
	openEditor,
	scrollThrough,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { realSlug } from "../helpers/real-post";
import {
	diffShapes,
	EDITOR_SURFACE,
	openRendered,
	PAGE_SURFACE,
	shapes,
	type Shape,
} from "../helpers/parity";

const TABLES = ":scope > .table-scroll, :scope > blockquote .table-scroll";

const cells = (nodes: (Shape | string)[]): Shape[] =>
	nodes.flatMap((node) =>
		typeof node === "string"
			? []
			: [
					...(["th", "td"].includes(node.tag) ? [node] : []),
					...cells(node.children),
				],
	);

const expectStyled = (tables: (Shape | string)[]) => {
	const all = cells(tables);
	expect(all.length).toBeGreaterThan(0);
	for (const cell of all) {
		expect(cell.style["border-top-width"]).toBe("1px");
		expect(cell.style["border-top-style"]).toBe("solid");
		expect(cell.style["padding-top"]).toBe("8px");
		expect(cell.style["padding-left"]).toBe("12px");
		expect(cell.style["vertical-align"]).toBe("top");
	}
	const heads = all.filter((cell) => cell.tag === "th");
	expect(heads.length).toBeGreaterThan(0);
	for (const head of heads)
		expect(head.style["background-color"]).not.toBe("rgba(0, 0, 0, 0)");
	for (const body of all.filter((cell) => cell.tag === "td"))
		expect(body.style["background-color"]).toBe("rgba(0, 0, 0, 0)");
};

const compare = async (editor: Page, rendered: Page) => {
	const inEditor = await shapes(editor, { ...EDITOR_SURFACE, items: TABLES });
	const onPage = await shapes(rendered, { ...PAGE_SURFACE, items: TABLES });
	expect(onPage.length).toBe(2);
	expect(inEditor.length).toBe(onPage.length);
	expectStyled(onPage);
	expect(diffShapes(inEditor, onPage)).toEqual([]);
};

const scheme = async (pages: Page[], colorScheme: "light" | "dark") => {
	for (const page of pages) {
		await page.emulateMedia({ colorScheme });
		await settleFrames(page);
	}
};

test.describe("tables", () => {
	test("d · both real-post tables match the page in light and dark", async ({
		page,
		context,
	}) => {
		await openEditor(page, realSlug);
		await scrollThrough(page);
		await waitForRenders(page);
		const rendered = await openRendered(context, realSlug);
		for (const colorScheme of ["light", "dark"] as const) {
			await scheme([page, rendered], colorScheme);
			await compare(page, rendered);
		}
		const dark = await shapes(rendered, { ...PAGE_SURFACE, items: TABLES });
		await scheme([rendered], "light");
		const light = await shapes(rendered, { ...PAGE_SURFACE, items: TABLES });
		const head = (nodes: (Shape | string)[]) =>
			cells(nodes).find((cell) => cell.tag === "th")!.style;
		expect(head(dark)["background-color"]).not.toBe(
			head(light)["background-color"],
		);
		expect(head(dark)["border-top-color"]).not.toBe(
			head(light)["border-top-color"],
		);
		await rendered.close();
	});

	test("d · tables span the column on desktop and scroll sideways inside it", async ({
		page,
		context,
	}) => {
		await openEditor(page, realSlug);
		await scrollThrough(page);
		const rendered = await openRendered(context, realSlug);
		const columns = (target: Page, root: string) =>
			target.evaluate((selector) => {
				const paragraph = document.querySelector<HTMLElement>(
					`${selector} > p`,
				)!;
				const tables = document.querySelectorAll<HTMLTableElement>(
					`${selector} > .table-scroll > table`,
				);
				return Array.from(tables).map((table) => {
					const cells = Array.from(table.rows[0].cells);
					const scroller = table.parentElement!;
					return {
						scroller: Math.round(scroller.getBoundingClientRect().width),
						table: Math.round(table.getBoundingClientRect().width),
						cells: Math.round(
							cells.at(-1)!.getBoundingClientRect().right -
								cells[0].getBoundingClientRect().left,
						),
						column: Math.round(paragraph.getBoundingClientRect().width),
						display: getComputedStyle(table).display,
						overflow: getComputedStyle(scroller).overflowX,
						page: document.documentElement.scrollWidth,
					};
				});
			}, root);
		for (const width of [1280, 1600]) {
			for (const target of [page, rendered])
				await target.setViewportSize({ width, height: 900 });
			await settleFrames(rendered);
			const wide = await columns(rendered, PAGE_SURFACE.root);
			expect(wide.length).toBe(2);
			for (const table of wide) {
				expect(table, `${width}`).toMatchObject({
					display: "table",
					overflow: "auto",
					page: width,
				});
				expect(table.scroller, `${width} wrapper`).toBe(table.column);
				expect(table.table, `${width} table`).toBe(table.column);
				expect(
					Math.abs(table.cells - table.column),
					`${width} cells span the column`,
				).toBeLessThanOrEqual(1);
			}
			expect(await columns(page, EDITOR_SURFACE.root)).toEqual(wide);
		}
		for (const target of [page, rendered])
			await target.setViewportSize({ width: 390, height: 844 });
		await settleFrames(rendered);
		const phone = await columns(rendered, PAGE_SURFACE.root);
		expect(phone.length).toBe(2);
		for (const table of phone) {
			expect(table).toMatchObject({
				display: "block",
				overflow: "auto",
				page: 390,
			});
			expect(table.scroller).toBe(table.column);
			expect(table.cells).toBeLessThanOrEqual(table.column);
		}
		expect(await columns(page, EDITOR_SURFACE.root)).toEqual(phone);
		await compare(page, rendered);
		await rendered.close();
	});
});
