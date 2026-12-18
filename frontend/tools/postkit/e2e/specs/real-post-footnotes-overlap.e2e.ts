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

type Clash = Awaited<ReturnType<typeof surfaceClash>>;

const otherNotes = (clash: Clash, own: string, marker: string) => {
	const mine = (entry: string) =>
		entry === marker || own.includes(entry.split("@")[0]!);
	return {
		covered: clash.covered.filter((entry) => !mine(entry)),
		obscured: clash.obscured.filter((entry) => !mine(entry)),
		hidden: clash.hidden,
	};
};

const lastNoteMenu = async (page: Page) => {
	const notes = page.locator(`${FOOTNOTES} li`);
	const note = notes.last();
	await hoverBlockStart(page, note);
	const grip = page.getByRole("button", { name: "Block actions" });
	await grip.click();
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	await settleFrames(page);
	const box = (await menu.boundingBox())!;
	const anchor = (await grip.boundingBox())!;
	const own = (await note.textContent()) ?? "";
	const marker = `marker ${await notes.count()}`;
	const flipped = box.y + box.height <= anchor.y + 1;
	const clash = flipped
		? CLEAR
		: otherNotes(await surfaceClash(menu, FOOTNOTES), own, marker);
	return { clash, box, anchor };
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
	const { clash, box: menu, anchor } = await lastNoteMenu(page);
	const height = page.viewportSize()!.height;
	await page.keyboard.press("Escape");
	await settleFrames(page);
	return {
		clash,
		inside: menu.x >= 8 && menu.y >= 0 && menu.y + menu.height <= height,
		clear:
			menu.y >= anchor.y + anchor.height - 1 ||
			menu.y + menu.height <= anchor.y + 1,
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

		test("h · the toolbar on the last paragraph never covers the footnotes, and the last note's menu covers no other note", async ({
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

		test("h · the last note's menu stays at its grip, clear of the other notes, after editing the last paragraph", async ({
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
