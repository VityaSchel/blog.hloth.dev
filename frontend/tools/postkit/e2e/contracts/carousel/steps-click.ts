import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { settleFrames } from "../../helpers/editor";
import { expectPeekOnly } from "../../helpers/inspector";
import { AFTER, selectionType, sheet, strip, title } from "./page";

const COUNT = /^Carousel\s*·\s*2 items\s*$/;

export const stripClickAfterEscape = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const text = page.locator(".postkit-content > p", { hasText: AFTER });
	await strip(page).scrollIntoViewIfNeeded();
	await text.click({ position: { x: 60, y: 10 } });
	await page.keyboard.press("Escape");
	await expect.poll(() => selectionType(page)).toBe("block");
	await text.click({ position: { x: 120, y: 10 } });
	await expect.poll(() => selectionType(page)).toBe("text");
	await strip(page).click({ position: { x: 8, y: 100 } });
	await settleFrames(page);
	await settleFrames(page);
	expect(await selectionType(page), "one strip click").toBe("node:carousel");
	await expectPeekOnly(page, COUNT);
	expect(await selectionType(page), "and it stays").toBe("node:carousel");
	await page.keyboard.press("Enter");
	await expect(sheet(page)).toBeVisible();
	await expect(title(page)).toHaveText(COUNT);
	expect(await readDisk(), "↵ changed no bytes").toBe(before);
};
