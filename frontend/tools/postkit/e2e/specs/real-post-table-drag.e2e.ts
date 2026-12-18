import { expect, test, type Page } from "@playwright/test";
import {
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { dragBar, type BarDrag } from "../helpers/table-drag";
import {
	editorGrid,
	editorTable,
	expectPageGrid,
	savedTable,
	tableSource,
} from "../helpers/table-edit";
import {
	cellCounts,
	expectOnlyTableChanged,
	intersects,
} from "../helpers/table-disk";

const expectOnScreen = (drag: BarDrag) =>
	expect(
		drag.previews.map(({ inView, overflow }) => ({ inView, overflow })),
	).toEqual(drag.previews.map(() => ({ inView: true, overflow: 0 })));

const expectUntouched = (drag: BarDrag) => {
	expect(new Set(drag.hashesDuring)).toEqual(new Set([drag.before]));
	expect(new Set(drag.filesDuring)).toEqual(new Set([drag.fileBefore]));
	expect(drag.after).not.toBe(drag.before);
};

const expectRowGhostsClear = (drag: BarDrag) => {
	for (const { ghosts, bar, next } of drag.previews) {
		expect(ghosts).not.toBeNull();
		expect(Math.abs(bar.top - (ghosts!.bottom + 2))).toBeLessThanOrEqual(1);
		if (next) expect(intersects(ghosts!, next)).toBe(false);
	}
};

const columnEdges = (page: Page) =>
	editorTable(page).evaluate((table) =>
		Array.from((table as HTMLTableElement).rows[0].cells).map((cell) => {
			const box = cell.getBoundingClientRect();
			return { left: box.left, right: box.right };
		}),
	);

test.use({ viewport: { width: 1600, height: 1600 } });

test.describe("real post · table drag", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost();
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("e · dragging the + bars previews, commits once, and drags back", async ({
		page,
	}) => {
		const base = await realSource();
		const rows = (await editorGrid(page)).length;
		const once = { posts: 1, writes: 1 };
		const none = { posts: 0, writes: 0 };
		const down = await dragBar(page, "Add row", [32, 64, 96]);
		expect(down.previews.map((preview) => preview.cells)).toEqual([3, 6, 9]);
		expectOnScreen(down);
		expectRowGhostsClear(down);
		expectUntouched(down);
		expect({ during: down.during, release: down.release }).toEqual({
			during: none,
			release: once,
		});
		expect(await editorGrid(page)).toHaveLength(rows + 3);
		const added = await savedTable(page);
		expect(cellCounts(added)).toEqual(Array(rows + 4).fill(3));
		expectOnlyTableChanged(await readRealPost(), base);
		const back = await dragBar(page, "Add row", [96, 40, 0]);
		expect(back.previews.map((preview) => preview.cells)).toEqual([9, 3, 0]);
		expect({ release: back.release, after: back.after }).toEqual({
			release: none,
			after: back.before,
		});
		const up = await dragBar(page, "Add row", [-96]);
		expect(up.previews).toMatchObject([{ cells: 3, removing: true }]);
		expect(up.release).toEqual(once);
		expect(await editorGrid(page)).toHaveLength(rows);
		expect(await savedTable(page)).toBe(tableSource(base));
		expect(await readRealPost()).toBe(base);

		const right = await dragBar(page, "Add column", [240, 360]);
		expect(right.previews.map((preview) => preview.cells)).toEqual([
			rows * 2,
			rows * 3,
		]);
		expectOnScreen(right);
		expectUntouched(right);
		expect({ during: right.during, release: right.release }).toEqual({
			during: none,
			release: once,
		});
		expect((await editorGrid(page))[0]).toHaveLength(6);
		const edges = await columnEdges(page);
		const ghosts = right.previews[1].ghosts!;
		expect(Math.abs(ghosts.left - edges[3].left)).toBeLessThanOrEqual(2);
		expect(Math.abs(ghosts.right - edges[5].right)).toBeLessThanOrEqual(2);
		for (const kept of edges.slice(0, 3))
			expect(kept.right).toBeLessThanOrEqual(ghosts.left + 2);
		const wide = await savedTable(page);
		expect(cellCounts(wide)).toEqual(Array(rows + 1).fill(6));
		expectOnlyTableChanged(await readRealPost(), base);
		const undo = await dragBar(page, "Add column", [360, 0]);
		expect(undo.release).toEqual(none);
		const left = await dragBar(page, "Add column", [-360]);
		expect(left.previews).toMatchObject([{ cells: 3, removing: true }]);
		expect(left.release).toEqual(once);
		expect((await editorGrid(page))[0]).toHaveLength(3);
		expect(await savedTable(page)).toBe(tableSource(base));
		expect(await readRealPost()).toBe(base);
		await expectPageGrid(page);
	});
});
