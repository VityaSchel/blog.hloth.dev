import { expect } from "@playwright/test";
import { settleFrames, toolbar } from "../../helpers/editor";
import { hoverBlockStart } from "../../helpers/real-post";
import { selectTextAcross } from "../../helpers/selection-paint";
import { press } from "../keys";
import type { ContractContext } from "../run";
import {
	boxOf,
	blockOf,
	textHidden,
	drag,
	enterBlockMode,
	GAP_X,
	GUTTER_X,
	MARQUEE,
	PIECES,
	selectionType,
	texts,
} from "./page";

const THREE = [
	"First paragraph with a f",
	"Second paragraph with bo",
	"Third paragraph closes t",
];

const marqueeThree = async ({ page }: ContractContext, x: number) => {
	await boxOf(page, "First paragraph");
	await page.evaluate(() => window.scrollBy(0, -200));
	await page.evaluate(() => {
		const first = Array.from(
			document.querySelectorAll(".postkit-content > p"),
		).find((p) => p.textContent?.startsWith("First paragraph"));
		if (first) window.scrollBy(0, first.getBoundingClientRect().top - 240);
	});
	const top = (await blockOf(page, "First paragraph").boundingBox())!;
	const bottom = (await blockOf(page, "Third paragraph").boundingBox())!;
	const start = top.y - 8;
	const hit = await page.evaluate(
		([px, py]) => document.elementFromPoint(px, py)?.closest("button") === null,
		[x, start] as const,
	);
	expect(hit, "the marquee start is clear of the grip").toBe(true);
	await drag(page, x, start, bottom.y + bottom.height / 2, false);
	await expect(page.locator(MARQUEE)).toHaveCount(1);
	expect(await texts(page)).toEqual(THREE);
	await page.mouse.up();
	await settleFrames(page);
	await expect(page.locator(MARQUEE)).toHaveCount(0);
	expect(await texts(page)).toEqual(THREE);
	expect(
		await textHidden(page),
		"blocks, not text: the text selection is hidden",
	).toBe(true);
	await expect(page.locator(PIECES)).toHaveCount(3);
};

export const marqueeLeft = (context: ContractContext) =>
	marqueeThree(context, GAP_X);

export const marqueeEdge = (context: ContractContext) =>
	marqueeThree(context, GUTTER_X);

export const marqueeRight = (context: ContractContext) =>
	marqueeThree(context, context.page.viewportSize()!.width - 4);

export const marqueeWide = async (context: ContractContext) => {
	await context.page.setViewportSize({ width: 1280, height: 900 });
	await settleFrames(context.page);
	await marqueeThree(context, 150);
};

export const textDrag = async ({ page }: ContractContext) => {
	const first = await boxOf(page, "First paragraph");
	const second = await boxOf(page, "Second paragraph");
	await page.mouse.move(first.x + 40, first.y + 8);
	await page.mouse.down();
	await page.mouse.move(first.x + 120, first.y + 10, { steps: 6 });
	await settleFrames(page);
	expect(await selectionType(page)).toBe("text");
	await page.mouse.move(second.x + 80, second.y + second.height / 2, {
		steps: 10,
	});
	await settleFrames(page);
	await page.mouse.up();
	await settleFrames(page);
	expect(await texts(page)).toEqual(THREE.slice(0, 2));
};

export const toolbarHides = async ({ page }: ContractContext) => {
	await selectTextAcross(
		blockOf(page, "First paragraph"),
		blockOf(page, "First paragraph"),
	);
	await expect(toolbar(page)).toBeVisible();
	await enterBlockMode(page, "Second paragraph");
	await press(page, "block.extendDown");
	await expect(toolbar(page)).toHaveCount(0);
};

export const shiftClickHandle = async ({ page }: ContractContext) => {
	await enterBlockMode(page, "First paragraph");
	await hoverBlockStart(page, blockOf(page, "Third paragraph"));
	const grip = page.getByRole("button", { name: /^Block actions/ });
	const box = (await grip.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await settleFrames(page);
	await page.keyboard.down("Shift");
	await page.mouse.down();
	await page.mouse.up();
	await page.keyboard.up("Shift");
	await settleFrames(page);
	expect(await texts(page)).toEqual(THREE);
	await expect(page.getByRole("menu", { name: "Block actions" })).toHaveCount(
		0,
	);
};

export const clickEnds = async ({ page }: ContractContext) => {
	await enterBlockMode(page, "Second paragraph");
	await blockOf(page, "Third paragraph").click({ position: { x: 30, y: 8 } });
	await settleFrames(page);
	expect(await selectionType(page)).toBe("text");
	await expect(page.locator(PIECES)).toHaveCount(0);
};

export const shiftClickText = async ({ page }: ContractContext) => {
	await enterBlockMode(page, "First paragraph");
	await blockOf(page, "Third paragraph").click({
		position: { x: 30, y: 8 },
		modifiers: ["Shift"],
	});
	await settleFrames(page);
	expect(await texts(page)).toEqual(THREE);
	await expect(page.locator(PIECES)).toHaveCount(3);
};
