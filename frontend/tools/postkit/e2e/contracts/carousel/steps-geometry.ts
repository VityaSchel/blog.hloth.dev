import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { settleFrames } from "../../helpers/editor";
import { expectInvariants } from "../../helpers/invariants";
import { activeLabel, openSettings, PANEL, settledFocus } from "./page";

const settled = (page: Page) =>
	page.waitForFunction(
		(selector) =>
			(
				document.querySelector(selector)?.getAnimations({ subtree: true }) ?? []
			).every((animation) => animation.playState !== "running"),
		PANEL,
	);

export const sheetGeometry = async ({ page, spec }: ContractContext) => {
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await settleFrames(page);
		await openSettings(page);
		const panel = page.locator(PANEL);
		const heading = panel.locator("h2").first();
		await expect(heading).toHaveText(/^Carousel/);
		const form = await panel.getAttribute("data-postkit-inspector");
		const label = `carousel ${form} at ${width}`;
		await settled(page);
		await expectInvariants(page, [PANEL], `${label}, list`, spec.waive);
		await panel.locator('[data-carousel-row="0"] [data-carousel-item]').click();
		await expect(heading).toHaveText(/Item 1 of 2/);
		await settledFocus(page);
		await settled(page);
		await expectInvariants(page, [PANEL], `${label}, item view`, spec.waive);
		await page.keyboard.press("Escape");
		await expect(heading).toHaveText(/^Carousel/);
		await expect.poll(() => activeLabel(page)).toMatch(/item 1 of 2/);
		if (form === "sheet") {
			await page.keyboard.press("Escape");
			await expect(page.locator(PANEL)).toHaveCount(0);
		}
		await page.locator(".postkit-content > p").first().click();
	}
};
