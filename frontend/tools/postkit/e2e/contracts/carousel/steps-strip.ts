import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { visibleToastCounts } from "../../helpers/toast-watch";
import { missingFiles } from "../../helpers/contract-page";
import { peekBar } from "../../helpers/inspector";
import { TYPING_QUIET_MS } from "blog.hloth.dev-editor/src/nodeviews/split-offer.ts";
import { answerAll, dropNamed, mediaOf } from "../upload-multi/page";
import {
	AFTER,
	CAROUSEL,
	expectDisk,
	expectRestored,
	items,
	selectedIndex,
	selectionType,
	selectItem,
	strip,
} from "./page";

export const arrowsStepAndStop = async ({ page }: ContractContext) => {
	await selectItem(page, 0);
	await press(page, "carousel.prev");
	expect(await selectedIndex(page), "← stops at the first item").toBe(0);
	await press(page, "carousel.next");
	expect(await selectedIndex(page)).toBe(1);
	await press(page, "carousel.next");
	expect(await selectedIndex(page), "→ stops at the last item").toBe(1);
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	expect(await selectedIndex(page), "↓ leaves the carousel").toBeNull();
};

export const moveWithChords = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await selectItem(page, 0);
	await press(page, "carousel.moveRight");
	await expectDisk(page, readDisk, "move-right");
	expect(await selectedIndex(page), "the moved item stays selected").toBe(1);
	await press(page, "carousel.moveLeft");
	await expectRestored(page, readDisk, before);
	await press(page, "carousel.moveRight");
	await waitForSaved(page);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
};

export const removeAndRestore = async (context: ContractContext) => {
	const { page, readDisk, before, directory } = context;
	const toasts = await visibleToastCounts(page);
	await selectItem(page, 0);
	await press(page, "carousel.removeItem");
	await expectDisk(page, readDisk, "remove-first");
	await selectItem(page, 0);
	await press(page, "carousel.removeItem");
	await expect(
		page.locator(CAROUSEL),
		"the last item takes the carousel",
	).toHaveCount(0);
	await expectDisk(page, readDisk, "removed");
	expect(await toasts.read(), "no toast").toEqual([0]);
	await press(page, "history.undo");
	await expect(page.locator(CAROUSEL)).toHaveCount(1);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	expect(missingFiles(before, directory), "the files are back").toEqual([]);
};

export const escapeLadder = async ({ page, readDisk }: ContractContext) => {
	await selectItem(page, 1);
	await press(page, "carousel.selectParent");
	expect(await selectionType(page)).toBe("node:carousel");
	await press(page, "component.leave");
	expect(await selectionType(page), "the second Esc returns the caret").toBe(
		"text",
	);
	await page.keyboard.type("Z");
	await waitForSaved(page);
	await expect.poll(readDisk).toContain(`Z${AFTER}`);
};

export const typeAfterCarousel = async ({
	page,
	readDisk,
}: ContractContext) => {
	await selectItem(page, 0);
	await press(page, "carousel.selectParent");
	await press(page, "component.typeAfter");
	await expectDisk(page, readDisk, "type-after");
};

const EDITOR_INSIDE = [
	`${CAROUSEL} > :not(figure)`,
	`${CAROUSEL} [data-postkit-handle]`,
	`${CAROUSEL} .postkit-chrome`,
	`${CAROUSEL} [data-split-offer]`,
].join(", ");

const editorInside = (page: ContractContext["page"]) =>
	page.locator(EDITOR_INSIDE).count();

export const stripStaysTheSite = async ({ page }: ContractContext) => {
	await strip(page).scrollIntoViewIfNeeded();
	const states: Record<string, number> = {};
	states.rest = await editorInside(page);
	await items(page).nth(1).hover();
	states.hover = await editorInside(page);
	await selectItem(page, 1);
	states.item = await editorInside(page);
	await press(page, "carousel.selectParent");
	states.carousel = await editorInside(page);
	expect(states, "nothing editor-made inside .carousel-items").toEqual({
		rest: 0,
		hover: 0,
		item: 0,
		carousel: 0,
	});
	expect(await strip(page).evaluate((element) => element.scrollLeft)).toBe(0);
};

export const multiDropOffersSplit = async ({ page }: ContractContext) => {
	await mediaOf(page);
	const gap = page.locator(".postkit-content > p", { hasText: AFTER });
	const images = page.locator(
		'.postkit-content > figure[data-component="Image"]',
	);
	await dropNamed(page, gap, ["IMG_10.png", "a.png", "IMG_2.png"]);
	await answerAll(page, 3);
	await expect(page.locator(CAROUSEL)).toHaveCount(2);
	const split = peekBar(page).locator("[data-split-offer]");
	await expect(split, "Split shows in the 40-px bar").toHaveText(
		"Split into images",
	);
	expect(await selectionType(page), "the new carousel is selected").toBe(
		"node:carousel",
	);
	await split.click();
	await expect(page.locator(CAROUSEL)).toHaveCount(1);
	await expect(images, "Split makes one Image per item").toHaveCount(3);
	const splitAt = Date.now();
	await expect
		.poll(() => Date.now() - splitAt, { message: "the author's quiet time" })
		.toBeGreaterThan(TYPING_QUIET_MS);
	await dropNamed(page, gap, ["b.png", "c.png"]);
	await answerAll(page, 2);
	await expect(split).toBeVisible();
	const shown = Date.now();
	await expect(split).toHaveCount(0, { timeout: 12_000 });
	expect(Date.now() - shown, "the offer lasts about 8 s").toBeGreaterThan(
		5_000,
	);
	await expect(page.locator(CAROUSEL), "the strip stays").toHaveCount(2);
};

export const noCap = async ({ page }: ContractContext) => {
	await mediaOf(page);
	const names = Array.from({ length: 12 }, (_, index) => `n${index + 10}.png`);
	await dropNamed(page, strip(page), names);
	await answerAll(page, names.length);
	await expect(items(page), "every file lands; there is no cap").toHaveCount(
		14,
	);
};
