import { expect, type Page } from "@playwright/test";
import type { ContractAction, ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { answerAll, dropNamed, mediaOf } from "../upload-multi/page";
import { items, openList, row, sheet, strip } from "./page";

const grip = (page: Page, index: number) =>
	sheet(page).locator(`[data-carousel-row="${index}"] [data-carousel-grip]`);

export const dragRow = async (page: Page, from: number, to: number) => {
	const start = (await grip(page, from).boundingBox())!;
	const target = (await sheet(page)
		.locator(`[data-carousel-row="${to}"]`)
		.boundingBox())!;
	await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
	await page.mouse.down();
	await page.mouse.move(target.x + 40, target.y + 12, { steps: 6 });
	await page.mouse.move(target.x + 40, target.y + 4, { steps: 3 });
	await expect(sheet(page).locator("[data-carousel-drop-line]")).toBeVisible();
	await page.mouse.up();
	await settleFrames(page);
};

export const ROW_ACTIONS: ContractAction[] = [
	{
		name: "⌫ on the second row removes that item",
		run: async (page) => {
			await row(page, 1).focus();
			await press(page, "carousel.rowRemove");
		},
		bytes: "carousel.remove-second.mdx",
		range: ["import carouselTwo", "Second slide"],
	},
	{
		name: "⇧⌘↓ on the first row moves it down",
		run: async (page) => {
			await row(page, 0).focus();
			await press(page, "carousel.rowDown");
		},
		bytes: "carousel.move-right.mdx",
		range: ["First slide"],
	},
	{
		name: "dragging the second row's grip above the first reorders",
		run: (page) => dragRow(page, 1, 0),
		bytes: "carousel.move-right.mdx",
		range: ["First slide"],
	},
];

const scrollState = (page: Page) =>
	sheet(page)
		.locator("[data-carousel-grid]")
		.evaluate((grid) => {
			for (let node = grid.parentElement; node; node = node.parentElement)
				if (node.scrollHeight > node.clientHeight + 1)
					return {
						top: Math.round(node.scrollTop),
						room: Math.round(
							node.scrollHeight - node.clientHeight - node.scrollTop,
						),
					};
			return { top: -1, room: -1 };
		});

const scrollTop = async (page: Page) => (await scrollState(page)).top;

export const dragAutoscrolls = async ({ page, readDisk }: ContractContext) => {
	await mediaOf(page);
	const names = Array.from({ length: 10 }, (_, index) => `s${index + 10}.png`);
	await dropNamed(page, strip(page), names);
	await answerAll(page, names.length);
	await expect(items(page)).toHaveCount(12);
	await waitForSaved(page);
	await openList(page);
	const top = await scrollTop(page);
	expect(top, "the 12-item list scrolls in the 450-px sheet").toBe(0);
	const body = (await sheet(page).boundingBox())!;
	const start = (await grip(page, 0).boundingBox())!;
	await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
	await page.mouse.down();
	const edge = body.y + body.height - 6;
	await page.mouse.move(start.x + 40, edge - 60, { steps: 4 });
	for (let hold = 0; hold < 8; hold += 1)
		await page.mouse.move(start.x + 40 + (hold % 2), edge, { steps: 2 });
	await expect
		.poll(() => scrollTop(page), { message: "the list autoscrolls" })
		.toBeGreaterThan(top);
	await expect
		.poll(async () => (await scrollState(page)).room, {
			message: "held at the edge, it scrolls to the end of the list",
			timeout: 15_000,
		})
		.toBeLessThanOrEqual(2);
	expect(
		await scrollTop(page),
		"the list scrolled well past its first rows",
	).toBeGreaterThan(100);
	const last = (await sheet(page)
		.locator('[data-carousel-row="11"]')
		.boundingBox())!;
	await page.mouse.move(last.x + 40, last.y + last.height - 4, { steps: 4 });
	await page.mouse.up();
	await waitForSaved(page);
	await expect
		.poll(async () => alts(await readDisk()).at(-1), {
			message: "the first item now sits last",
		})
		.toBe("First slide");
};

const alts = (text: string) =>
	[
		...(/<Carousel>[\s\S]*?<\/Carousel>/.exec(text)?.[0] ?? "").matchAll(
			/alt="([^"]*)"/g,
		),
	].map((match) => match[1]);
