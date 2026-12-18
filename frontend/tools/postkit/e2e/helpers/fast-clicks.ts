import { expect, type Locator, type Page } from "@playwright/test";
import { press } from "../contracts/keys";
import type { ContractContext } from "./contract-types";
import { settleFrames, waitForSaved } from "./editor";

const SHEET = "[data-postkit-inspector=sheet]";
const PADDED = "#postkit-field-background";
const GAPS = [60, 120, 250];
const CLICKS = 4;

type Album = { item: (page: Page) => Locator; before: string; source: string };

const center = (target: Locator) =>
	target.evaluate((element) => {
		const { left, top, width, height } = element.getBoundingClientRect();
		return { x: left + width / 2, y: top + height / 2 };
	});

const settled = async (page: Page) => {
	await expect
		.poll(() =>
			page.locator(SHEET).evaluate((root) => root.getAnimations().length),
		)
		.toBe(0);
	await settleFrames(page);
};

const bringTo = async (page: Page, item: Locator, y: number) => {
	const at = await center(item);
	await page.evaluate(
		(top) => window.scrollBy({ top, behavior: "instant" }),
		at.y - y,
	);
	await settleFrames(page);
	const spot = await center(item);
	expect(Math.abs(spot.y - y), "the picture lies low").toBeLessThan(2);
	return spot;
};

const docHandle = (page: Page) =>
	page.evaluateHandle(() => window.__postkit!.view.state.doc);

export const fastClicksChangeNothing =
	({ item, before: text, source }: Album) =>
	async ({ page, readDisk, before }: ContractContext) => {
		const sheet = page.locator(SHEET);
		const padded = sheet.locator(PADDED);
		const paragraph = page.locator(".postkit-content > p", { hasText: text });
		await item(page).click();
		await item(page).click();
		await settled(page);
		const { y } = await center(padded);
		for (const gap of GAPS) {
			await paragraph.click();
			await expect(sheet).toHaveCount(0);
			const spot = await bringTo(page, item(page), y);
			const doc = await docHandle(page);
			await page.mouse.click(spot.x, spot.y, {
				clickCount: CLICKS,
				delay: gap / 2,
			});
			await settled(page);
			expect(
				await doc.evaluate((seen) => seen === window.__postkit!.view.state.doc),
				`clicks ${gap} ms apart change nothing, not even back and forth`,
			).toBe(true);
			await expect(padded).not.toBeChecked();
			await expect(sheet.locator("h2")).toHaveText(/^Item 1 of/);
			await waitForSaved(page);
			expect(await readDisk(), "no bytes changed").toBe(before);
		}
		await padded.click({ position: { x: 24, y: 12 } });
		await expect(padded, "a click of its own works at once").toBeChecked();
		await waitForSaved(page);
		await expect
			.poll(readDisk)
			.toBe(before.replace(`{${source}} />`, `{${source}} background />`));
		await page.evaluate(() => window.__postkit!.view.focus());
		await press(page, "history.undo");
		await waitForSaved(page);
		await expect.poll(readDisk, { message: "⌘Z restores" }).toBe(before);
	};
