import { expect, test, type Page } from "@playwright/test";
import {
	openEditor,
	scrollThrough,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { EDITOR_SURFACE, openRendered, PAGE_SURFACE } from "../helpers/parity";
import {
	realSlug,
	realSource,
	writeRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { tableSource } from "../helpers/table-edit";
import { THEMES } from "../helpers/visual-shots";

const COLUMNS = 14;
const WIDTHS = [720, 1280, 1600];

const row = (cells: string[]) => `| ${cells.join(" | ")} |`;

const wideTable = () => {
	const names = Array.from({ length: COLUMNS }, (_, index) =>
		index < 3 ? ["Italics", "Bold", "Code"][index] : `Heading ${index + 1}`,
	);
	const body = ["_italics_", "**bold**", "`code`"];
	return [
		row(names),
		row(names.map(() => "---")),
		row(names.map((_, index) => body[index] ?? `Cell ${index + 1}`)),
	].join("\n");
};

const spread = (target: Page, root: string) =>
	target.evaluate((selector) => {
		const scroller = Array.from(
			document.querySelectorAll<HTMLElement>(`${selector} > .table-scroll`),
		).find((element) => element.textContent?.includes("Heading 14"))!;
		const paragraph = document
			.querySelector(`${selector} > p`)!
			.getBoundingClientRect();
		const box = scroller.getBoundingClientRect();
		const table = scroller.querySelector("table")!;
		const y = table.rows[1].getBoundingClientRect();
		const past = document
			.elementsFromPoint(paragraph.right + 2, (y.top + y.bottom) / 2)
			.some((element) => element.matches("td, th"));
		return {
			columns: table.rows[0].cells.length,
			display: getComputedStyle(table).display,
			left: Math.round(box.left),
			right: Math.round(box.right),
			columnLeft: Math.round(paragraph.left),
			columnRight: Math.round(paragraph.right),
			overflow: scroller.scrollWidth - scroller.clientWidth,
			page: document.documentElement.scrollWidth,
			viewport: document.documentElement.clientWidth,
			past,
		};
	}, root);

const scrolls = async (target: Page, root: string, name: string) => {
	const scroller = target
		.locator(`${root} > .table-scroll`, { hasText: "Heading 14" })
		.first();
	await scroller.scrollIntoViewIfNeeded();
	const box = (await scroller.boundingBox())!;
	await target.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await target.mouse.wheel(400, 0);
	await expect
		.poll(() => scroller.evaluate((element) => element.scrollLeft))
		.toBeGreaterThan(0);
	expect(await target.evaluate(() => window.scrollX)).toBe(0);
	await settleFrames(target);
	await target.screenshot({
		path: test.info().outputPath(`${name}.png`),
		clip: {
			x: 0,
			y: Math.max(0, box.y - 40),
			width: target.viewportSize()!.width,
			height: box.height + 80,
		},
	});
	await scroller.evaluate((element) => (element.scrollLeft = 0));
};

test.afterEach(({ page }) => resetRealPost(page));

test("a 14-column table scrolls inside the content column on the page and in the editor", async ({
	page,
	context,
}) => {
	test.setTimeout(180_000);
	const source = await realSource();
	await page.request.get(`/${realSlug}`);
	await writeRealPost(source.replace(tableSource(source), wideTable()));
	await openEditor(page, realSlug);
	await scrollThrough(page);
	await waitForRenders(page);
	const rendered = await openRendered(context, realSlug);
	for (const width of WIDTHS)
		for (const colorScheme of THEMES) {
			for (const target of [page, rendered]) {
				await target.setViewportSize({ width, height: 900 });
				await target.emulateMedia({ colorScheme });
				await settleFrames(target);
			}
			for (const [target, root] of [
				[rendered, PAGE_SURFACE.root],
				[page, EDITOR_SURFACE.root],
			] as const) {
				const label = `${width} ${colorScheme} ${root}`;
				const m = await spread(target, root);
				console.log(`[table-wide] ${label} ${JSON.stringify(m)}`);
				expect(m.columns, label).toBe(COLUMNS);
				expect(m.display, label).toBe(width < 768 ? "block" : "table");
				expect(m.overflow, `${label} scrolls`).toBeGreaterThan(0);
				expect(m.page, `${label} document width`).toBe(m.viewport);
				expect(m.left, `${label} left`).toBe(m.columnLeft);
				expect(m.right, `${label} right`).toBeLessThanOrEqual(m.columnRight);
				expect(m.past, `${label} cells past the column`).toBe(false);
				const surface = target === page ? "editor" : "page";
				await scrolls(target, root, `${width}-${colorScheme}-${surface}`);
			}
		}
	await rendered.close();
});
