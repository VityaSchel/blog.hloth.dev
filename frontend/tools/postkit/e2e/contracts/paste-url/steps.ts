import { expect, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import {
	expectFile,
	expectMenu,
	HEADING,
	keys,
	menu,
	pasteAt,
	pasteOnNewLine,
	YOUTUBE,
} from "./page";

export const typingKeepsLink = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await expectMenu(page, ["Link", "Embed", "Rich link"]);
	await page.keyboard.type(" and more");
	await expect(menu(page)).toBeHidden();
	await expectFile(context, "paste-url.typed.mdx");
};

export const enterIsNewLine = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await expect(menu(page)).toBeVisible();
	await keys(page, "Enter");
	await expect(menu(page)).toBeHidden();
	await page.keyboard.type("next line");
	await expectFile(context, "paste-url.enter.mdx");
};

export const clickKeepsLink = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await expect(menu(page)).toBeVisible();
	await page
		.locator(".postkit-content p", { hasText: "Third paragraph" })
		.click();
	await syncSelection(page);
	await expect(menu(page)).toBeHidden();
	await expectFile(context, "paste-url.link.mdx");
};

export const headingHasNoMenu = async (context: ContractContext) => {
	const { page } = context;
	await context.caretAt(HEADING);
	await pasteAt(page, YOUTUBE);
	await settleFrames(page);
	await expect(menu(page)).toBeHidden();
	await expect(
		page.locator(".postkit-content h2 a", { hasText: YOUTUBE }),
	).toHaveAttribute("href", YOUTUBE);
};

const placement = async (page: Page) => {
	const link = page.locator(`.postkit-content a[href="${YOUTUBE}"]`).first();
	const line = (await link.boundingBox())!;
	const box = (await menu(page).boundingBox())!;
	const room = page.viewportSize()!.height - (line.y + line.height);
	return { line, box, fitsBelow: room >= box.height + 4 + 16 };
};

export const anchoredUnderLink = async (context: ContractContext) => {
	const { page } = context;
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await pasteOnNewLine(context, YOUTUBE);
		await expect(menu(page)).toBeVisible();
		const { line, box, fitsBelow } = await placement(page);
		const gap = fitsBelow
			? box.y - (line.y + line.height)
			: line.y - (box.y + box.height);
		expect(
			gap,
			fitsBelow ? "below the link" : "above it, no room below",
		).toBeGreaterThanOrEqual(0);
		expect(gap).toBeLessThan(12);
		expect(Math.abs(box.x - line.x), "start-aligned with it").toBeLessThan(2);
		expect(box.x + box.width).toBeLessThanOrEqual(width - 15.5);
		await keys(page, "Escape");
		await expect(menu(page)).toBeHidden();
	}
};
