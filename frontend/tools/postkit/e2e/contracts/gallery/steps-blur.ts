import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import {
	expectDisk,
	expectRestored,
	grid,
	openSettings,
	PANEL,
	row,
	sheet,
	title,
} from "./page";

const REVEAL = "data-postkit-reveal";

const itemFilter = (context: ContractContext, index: number) =>
	grid(context.page)
		.locator(`[data-postkit-item="${index}"] img`)
		.first()
		.evaluate((image) => getComputedStyle(image).filter);

export const itemBlur = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await openSettings(page);
	await row(page, 1).click();
	await expect(title(page)).toHaveText(/Item 2 of 3/);
	const toggle = page
		.locator(PANEL)
		.getByRole("switch", { name: "Blur until clicked" });
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	await toggle.click();
	await expect(toggle).toHaveAttribute("aria-checked", "true");
	await expectDisk(page, readDisk, "blur");
	const media = grid(page).locator('[data-postkit-item="1"]');
	await expect(media.locator("details[inert]")).toHaveCount(1);
	await expect(media, "the open item shows sharp").toHaveAttribute(REVEAL, "");
	await expect.poll(() => itemFilter(context, 1)).toBe("none");
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await expect(sheet(page)).toHaveCount(0);
	await page.locator(".postkit-content > p").first().click();
	await expect(media).not.toHaveAttribute(REVEAL, "");
	await expect.poll(() => itemFilter(context, 1)).toContain("blur(");
	expect(await itemFilter(context, 0), "other items stay sharp").toBe("none");
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before);
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "blur");
};
