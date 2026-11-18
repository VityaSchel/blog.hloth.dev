import { expect, type Locator, type Page } from "@playwright/test";
import { placeCaret, settleFrames, waitForSaved } from "./editor";
import { readFixture } from "./server";
import { setTheme } from "./visual-pairs";
import { THEMES } from "./visual-shots";

export const MOD = process.platform === "darwin" ? "Meta" : "Control";

export type BlockState = { type: string; texts: string[]; from: number };

export const blockState = (page: Page): Promise<BlockState> =>
	page.evaluate(() => {
		const { selection, doc } = window.__postkit!.view.state;
		const { type } = selection.toJSON() as { type: string };
		const texts: string[] = [];
		if (type === "block")
			for (let pos = selection.from; pos < selection.to; ) {
				const node = doc.nodeAt(pos)!;
				texts.push(node.textContent.trim().slice(0, 24));
				pos += node.nodeSize;
			}
		return { type, texts, from: selection.from };
	});

export const highlighted = (page: Page) =>
	page.locator(".postkit-block-selection > .postkit-block-piece");

export const paragraph = (page: Page, text: string) =>
	page.locator(".postkit-content p", { hasText: text }).first();

export const press = async (page: Page, key: string, times = 1) => {
	for (let step = 0; step < times; step += 1) {
		await page.keyboard.press(key);
		await settleFrames(page);
	}
};

export const selectBlockOf = async (page: Page, target: Locator) => {
	await placeCaret(page, target);
	await press(page, "Escape");
	await expect.poll(async () => (await blockState(page)).type).toBe("block");
};

export const expectDisk = async (page: Page, expected: string) => {
	await waitForSaved(page);
	await expect.poll(() => readFixture(), { timeout: 10_000 }).toBe(expected);
};

export const removeBlocks = (source: string, ...blocks: string[]) =>
	blocks.reduce((text, block) => text.replace(`${block}\n\n`, ""), source);

export const leftMargin = async (page: Page) => {
	const box = (await page.locator(".postkit-content").boundingBox())!;
	const first = (await paragraph(page, "quick brown fox").boundingBox())!;
	return Math.max(box.x + 2, first.x - 30);
};

export const marquee = async (
	page: Page,
	x: number,
	from: number,
	to: number,
) => {
	await page.mouse.move(x, from);
	await page.mouse.down();
	await page.mouse.move(x + 40, (from + to) / 2, { steps: 8 });
	await page.mouse.move(x + 60, to, { steps: 8 });
	await settleFrames(page);
};

export const shootThemes = async (
	page: Page,
	name: string,
	around: Locator,
) => {
	const browser = page.context().browser()?.browserType().name();
	const suffix = browser && browser !== "chromium" ? `-${browser}` : "";
	for (const theme of THEMES) {
		await setTheme(page, theme);
		const box = (await around.boundingBox())!;
		const top = Math.max(0, box.y - 80);
		const clip = {
			x: 0,
			y: top,
			width: page.viewportSize()!.width,
			height: Math.min(page.viewportSize()!.height - top, box.height + 160),
		};
		await page.screenshot({
			path: `test-results/${process.env.E2E_PORT ?? 4610}/block-selection/${name}-${theme}${suffix}.png`,
			clip,
		});
		await expect(page).toHaveScreenshot(`${name}-${theme}${suffix}.png`, {
			clip,
		});
	}
	await setTheme(page, "light");
};
