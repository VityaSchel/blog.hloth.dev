import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { caretAt } from "../../helpers/contract-page";
import { setTheme } from "../../helpers/visual-pairs";
import { THEMES } from "../../helpers/visual-shots";
import {
	hueRatio,
	pixelsOf,
	regionOf,
	shootRegion,
} from "../../helpers/selection-paint";
import { press } from "../keys";
import type { ContractContext } from "../run";
import {
	announced,
	enterBlockMode,
	extend,
	PIECES,
	selectionType,
	selectTextBetween,
	boxOf,
	colorShares,
	texts,
} from "./page";

const BLUE_TEAL = [180, 200, 220];

export const selectionPaint = async ({ page }: ContractContext) => {
	for (const [width, theme] of [720, 1280].flatMap((size) =>
		THEMES.map((name) => [size, name] as const),
	)) {
		await page.setViewportSize({ width, height: 900 });
		await setTheme(page, theme);
		await boxOf(page, "First paragraph");
		await page.evaluate(() => window.scrollBy(0, -120));
		await enterBlockMode(page, "First paragraph");
		await press(page, "block.extendDown");
		await expect(page.locator(PIECES)).toHaveCount(2);
		await settleFrames(page);
		const region = await regionOf(page.locator(PIECES).first(), 4);
		const shot = await shootRegion(page, region, `blocks-${width}-${theme}`);
		const blocks = await pixelsOf(shot);
		const gold = await colorShares(shot);
		await press(page, "block.exit");
		await page.keyboard.press("ArrowRight");
		await settleFrames(page);
		const rest = await colorShares(
			await shootRegion(page, region, `rest-${width}-${theme}`),
		);
		await selectTextBetween(page, "First paragraph", "Second paragraph");
		await settleFrames(page);
		expect(await selectionType(page)).toBe("text");
		const text = await colorShares(
			await shootRegion(page, region, `text-${width}-${theme}`),
		);
		expect(gold.top, "block mode tints the blocks").not.toBe(rest.top);
		const highlight = text.topNew(rest);
		expect(highlight, "a text selection paints its own highlight").toBeTruthy();
		expect(
			gold.share(highlight!),
			"no text highlight on top of the gold",
		).toBeLessThan(0.01);
		expect(
			gold.share(gold.top),
			"the gold covers as much as the plain background: no highlight runs on top",
		).toBeGreaterThan(rest.share(rest.top) - 0.05);
		expect(
			rest.share(rest.top) - text.share(rest.top),
			"the text highlight covers a visible share, so the check above can see one",
		).toBeGreaterThan(0.1);
		for (const hue of BLUE_TEAL)
			expect(
				hueRatio(blocks, hue),
				`no blue or teal (${hue}°) on the gold`,
			).toBeLessThan(0.01);
		await page.keyboard.press("ArrowRight");
	}
	await setTheme(page, "light");
};

const russian = (
	page: Page,
	key: string,
	code: string,
	keyCode: number,
	alt = false,
) =>
	page.evaluate(
		({ key, code, keyCode, alt }) => {
			const event = new KeyboardEvent("keydown", {
				key,
				code,
				metaKey: navigator.platform.startsWith("Mac"),
				ctrlKey: !navigator.platform.startsWith("Mac"),
				altKey: alt,
				bubbles: true,
				cancelable: true,
			});
			Object.defineProperty(event, "keyCode", { get: () => keyCode });
			Object.defineProperty(event, "which", { get: () => keyCode });
			window.__postkit!.view.dom.dispatchEvent(event);
			return event.defaultPrevented;
		},
		{ key, code, keyCode, alt },
	);

export const russianLayout = async ({ page }: ContractContext) => {
	await caretAt(page, "Second paragraph");
	expect(await russian(page, "ф", "KeyA", 65)).toBe(true);
	await settleFrames(page);
	expect(await selectionType(page)).toBe("text");
	expect(await russian(page, "ф", "KeyA", 65)).toBe(true);
	await settleFrames(page);
	expect((await texts(page)).length).toBeGreaterThan(5);
	await enterBlockMode(page, "Third paragraph");
	expect(await russian(page, '"', "Digit2", 50, true)).toBe(true);
	await settleFrames(page);
	await expect(
		page.locator(".postkit-content h2", { hasText: "Third paragraph" }),
	).toHaveCount(1);
};

export const typingHint = async ({
	page,
	before,
	readDisk,
}: ContractContext) => {
	await enterBlockMode(page, "Second paragraph");
	await extend(page, "block.extendDown", 1);
	await page.keyboard.type("x");
	await expect(page.locator("[data-postkit-typing-hint]")).toBeVisible();
	await expect.poll(() => announced(page)).toMatch(/Enter to edit/);
	expect(await readDisk()).toBe(before);
	await page.keyboard.press("ArrowDown");
	await expect(page.locator("[data-postkit-typing-hint]")).toHaveCount(0);
	await enterBlockMode(page, "Third paragraph");
	await page.keyboard.type("Z");
	await waitForSaved(page);
	await expect
		.poll(readDisk)
		.toBe(before.replace("Third paragraph closes", "Third paragraphZ closes"));
};
