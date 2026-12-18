import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { settleFrames } from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { grid, selectionType } from "../gallery/page";
import {
	addLink,
	caretOutOfGrid,
	commitCaption,
	expectDisk,
	expectedFile,
	expectSource,
	field,
	historySteps,
	LINK,
	MENU,
	openPicture,
	overlay,
	PANEL,
	pauseUntilDrawn,
	selectPicture,
	typeCaption,
	undoTo,
} from "./page";

const drawn = (page: Page, index: number) =>
	overlay(page, index).evaluate((caption) => {
		const cell = caption.closest(".gallery-cell")!.getBoundingClientRect();
		const box = caption.getBoundingClientRect();
		const link = caption.querySelector("a");
		return {
			text: (caption as HTMLElement).innerText.trim(),
			breaks: caption.querySelectorAll("br").length,
			href:
				link?.getAttribute("href") ?? link?.getAttribute("data-href") ?? null,
			color: getComputedStyle(caption).color,
			bottom: Math.round(cell.bottom - box.bottom),
			inside: box.left >= cell.left - 1 && box.right <= cell.right + 1,
		};
	});

const published = async (page: Page, index: number) => {
	const context = await page
		.context()
		.browser()!
		.newContext({ serviceWorkers: "block" });
	const reader = await context.newPage();
	const { origin } = new URL(page.url());
	await reader.goto(`${origin}/${useFixture("gallery").slug}`);
	const caption = reader
		.locator("figure.gallery .gallery-cell")
		.nth(index)
		.locator("figcaption");
	const found = await caption.evaluate((node) => ({
		text: (node as HTMLElement).innerText.trim(),
		breaks: node.querySelectorAll("br").length,
		href: node.querySelector("a")?.getAttribute("href") ?? null,
		color: getComputedStyle(node).color,
	}));
	await context.close();
	return found;
};

export const linkDrawnLikeThePage = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const errors = collectErrors(page);
	await openPicture(page);
	await addLink(page, page.locator(PANEL));
	await expectDisk(page, readDisk, "link");
	await expect
		.poll(() => drawn(page, 1))
		.toMatchObject({
			text: "Seen at the market",
			href: "https://example.org",
			color: "rgb(255, 255, 255)",
			bottom: 0,
			inside: true,
		});
	const own = await drawn(page, 1);
	const site = await published(page, 1);
	expect(site, "the page draws the same caption").toEqual({
		text: own.text,
		breaks: own.breaks,
		href: own.href,
		color: own.color,
	});
	await expect(overlay(page, 0), "other pictures stay bare").toHaveCount(0);
	expect(errors, "console errors and page errors").toEqual([]);
};

export const linesAndMoveOn = async ({ page, readDisk }: ContractContext) => {
	await openPicture(page);
	await typeCaption(page, LINK);
	await page.keyboard.press("Enter");
	await expect(field(page), "↵ stays in the field").toBeFocused();
	await page.keyboard.type("Second line");
	await expect(field(page)).toHaveValue(`${LINK}\nSecond line`);
	await commitCaption(page);
	await expectDisk(page, readDisk, "lines");
	await expect
		.poll(() => drawn(page, 1))
		.toMatchObject({
			text: "Seen at the market\nSecond line",
			breaks: 1,
		});
	expect((await published(page, 1)).breaks, "the page breaks there too").toBe(
		1,
	);
};

export const clearWritesBack = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await openPicture(page);
	await addLink(page, page.locator(PANEL));
	await expectDisk(page, readDisk, "link");
	await field(page).click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("Backspace");
	await commitCaption(page);
	await expectSource(
		page,
		readDisk,
		before,
		"an empty field writes <Image … />",
	);
	await expect(overlay(page, 1)).toHaveCount(0);
};

export const oneSessionOneUndo = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await openPicture(page);
	const steps = await historySteps(page);
	await page.clock.install();
	await typeCaption(page, "Seen");
	await pauseUntilDrawn(page, "Seen");
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.press("Backspace");
	await pauseUntilDrawn(page, null);
	await page.keyboard.type(LINK);
	await pauseUntilDrawn(page, "Seen at the market");
	await commitCaption(page);
	expect(await historySteps(page), "the session is one history step").toBe(
		steps + 1,
	);
	await expectDisk(page, readDisk, "link");
	await undoTo(context, before, "one ⌘Z undoes the whole session");
	await expect(overlay(page, 1)).toHaveCount(0);
	await undoTo(
		context,
		await expectedFile("link"),
		"⇧⌘Z writes it again",
		"history.redo",
	);
};

export const menuFocusesField = async ({ page, readDisk }: ContractContext) => {
	await selectPicture(page, 2);
	await page.keyboard.press("ControlOrMeta+/");
	await expect(page.locator(MENU), "⌘/ opens Block actions").toBeVisible();
	await page
		.locator(MENU)
		.getByRole("menuitem", { name: "Add caption", exact: true })
		.click();
	await expect(field(page), "the Caption field has focus").toBeFocused();
	await expect(page.locator(PANEL)).toContainText("Item 3 of 3");
	expect(await selectionType(page), "the picture stays selected").toBe(
		"node:image",
	);
	expect(await caretOutOfGrid(page)).toMatchObject({ type: "node" });
	await page.keyboard.type("From the menu");
	await commitCaption(page);
	await expectDisk(page, readDisk, "menu");
	await expect
		.poll(() => drawn(page, 2))
		.toMatchObject({
			text: "From the menu",
		});
	await page.keyboard.press("Escape");
	await selectPicture(page, 2);
	await grid(page)
		.locator(":scope > [data-postkit-slot] > [data-component]")
		.nth(2)
		.click({ button: "right", position: { x: 40, y: 40 } });
	await expect(page.locator(MENU)).toBeVisible();
	await expect(
		page.locator(MENU).getByRole("menuitem", { name: "Add caption" }),
		"a captioned picture offers no Add caption",
	).toHaveCount(0);
	await page.keyboard.press("Escape");
	await settleFrames(page);
};
