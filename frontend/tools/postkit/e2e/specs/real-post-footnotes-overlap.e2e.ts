import { expect, test, type Page } from "@playwright/test";
import {
	openEditor,
	scrollThrough,
	settleFrames,
	syncSelection,
	toolbar,
} from "../helpers/editor";
import { realSlug, resetRealPost, hoverBlockStart } from "../helpers/real-post";
import { FOOTNOTES, surfaceClash } from "../helpers/surfaces";
import { wordPoint } from "../helpers/components";
import { breakClickChain } from "../helpers/input";

const CLEAR = { covered: [], obscured: [], hidden: [] };

const lastParagraph = (page: Page) =>
	page.locator(".postkit-content p").filter({ hasText: "salamanders" });

const selectWord = async (page: Page, word: string) => {
	const point = (await wordPoint(lastParagraph(page), word))!;
	await breakClickChain(page, lastParagraph(page), point);
	await page.mouse.dblclick(point.x, point.y);
	await syncSelection(page);
	await expect(toolbar(page)).toBeVisible();
};

const toolbarAt = async (page: Page, word: string, top: number | null) => {
	const last = lastParagraph(page);
	await last.scrollIntoViewIfNeeded();
	if (top !== null)
		await last.evaluate((element, offset) => {
			window.scrollBy(0, element.getBoundingClientRect().top - offset);
		}, top);
	await selectWord(page, word);
	await settleFrames(page);
	const bar = (await toolbar(page).boundingBox())!;
	const range = await page.evaluate(() => {
		const { top, bottom } = getSelection()!
			.getRangeAt(0)
			.getBoundingClientRect();
		return { top, bottom };
	});
	const clash = await surfaceClash(toolbar(page), FOOTNOTES);
	const selected = await page.evaluate(() => getSelection()?.toString());
	await page.keyboard.press("Escape");
	await page.keyboard.press("ArrowRight");
	const placement =
		bar.y + bar.height <= range.top + 1
			? "above"
			: bar.y >= range.bottom - 1
				? "below"
				: "over";
	return { clash, selected, placement };
};

const lastNoteMenu = async (page: Page) => {
	await hoverBlockStart(page, page.locator(`${FOOTNOTES} li`).last());
	await page.getByRole("button", { name: "Block actions" }).click();
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	await settleFrames(page);
	const box = (await menu.boundingBox())!;
	return { clash: await surfaceClash(menu, FOOTNOTES), box };
};

const scrolledToolbar = async (page: Page) => {
	const last = lastParagraph(page);
	await last.scrollIntoViewIfNeeded();
	await selectWord(page, "salamanders");
	const clashes: string[] = [];
	for (let step = 0; step < 24; step += 1) {
		await page.mouse.wheel(0, 40);
		await settleFrames(page);
		const top = (await last.boundingBox())!.y;
		const { covered, obscured } = await surfaceClash(toolbar(page), FOOTNOTES);
		if (covered.length || obscured.length)
			clashes.push(
				`${Math.round(top)}: ${[...covered, ...obscured].join(", ")}`,
			);
		if (top < -40) break;
	}
	await page.keyboard.press("Escape");
	return clashes;
};

const menuBelowNotes = async (page: Page) => {
	const { clash, box: menu } = await lastNoteMenu(page);
	const section = (await page.locator(FOOTNOTES).boundingBox())!;
	const height = page.viewportSize()!.height;
	await page.keyboard.press("Escape");
	await settleFrames(page);
	return {
		clash,
		inside: menu.x >= 8 && menu.y >= 0 && menu.y + menu.height <= height,
		clear:
			menu.x + menu.width <= section.x + 1 ||
			menu.y >= section.y + section.height - 1,
	};
};

const MENU_CLEAR = { clash: CLEAR, inside: true, clear: true };

for (const viewport of [
	{ width: 1280, height: 900 },
	{ width: 1280, height: 560 },
	{ width: 1024, height: 768 },
	{ width: 820, height: 520 },
	{ width: 390, height: 844 },
])
	test.describe(`real post · footnote overlap at ${viewport.width}x${viewport.height}`, () => {
		test.use({ viewport });

		test.beforeEach(async ({ page }) => {
			await openEditor(page, realSlug);
			await scrollThrough(page);
		});

		test.afterEach(({ page }) => resetRealPost(page));

		test("h · the toolbar on the last paragraph and the last note's menu never cover the footnotes", async ({
			page,
		}) => {
			for (const word of ["salamanders", "creatures"])
				for (const top of [null, 16]) {
					const { clash, selected, placement } = await toolbarAt(
						page,
						word,
						top,
					);
					expect({ top, clash, selected, placement }).toEqual({
						top,
						clash: CLEAR,
						selected: word,
						placement: placement === "below" ? "below" : "above",
					});
				}
			const { clash, box } = await lastNoteMenu(page);
			expect(clash).toEqual(CLEAR);
			expect(box.x).toBeGreaterThanOrEqual(8);
		});

		test("h · a toolbar kept open while scrolling never flips over the footnotes", async ({
			page,
		}) => {
			expect(await scrolledToolbar(page)).toEqual([]);
		});

		test("h · the last note's menu stays below the notes after editing the last paragraph", async ({
			page,
		}) => {
			const last = lastParagraph(page);
			await last.scrollIntoViewIfNeeded();
			await last.click({ position: { x: 30, y: 8 } });
			await syncSelection(page);
			expect(await menuBelowNotes(page)).toEqual(MENU_CLEAR);
			await last.click({ position: { x: 30, y: 8 } });
			await page.keyboard.type(" x");
			await syncSelection(page);
			expect(await menuBelowNotes(page)).toEqual(MENU_CLEAR);
			const note = page.locator(`${FOOTNOTES} li`).last();
			await note.evaluate((element) =>
				window.scrollBy(0, element.getBoundingClientRect().top - 60),
			);
			await settleFrames(page);
			expect(await menuBelowNotes(page)).toEqual(MENU_CLEAR);
		});
	});
