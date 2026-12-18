import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";
import { settleFrames } from "./editor";
import { handleTarget } from "./handles";
import { chooseBlockAction } from "./real-post";

const SPAN = 64;
const INK = 60;
const GAP = 6;

export const markerInk = async (page: Page, list: Locator) => {
	await list.evaluate((element) => element.scrollIntoView({ block: "center" }));
	const viewport = page.viewportSize();
	await page.mouse.move((viewport?.width ?? 1280) - 4, 4);
	await settleFrames(page);
	const first = list.locator(":scope > li").first();
	const box = (await first.boundingBox())!;
	const clip = { x: box.x - SPAN, y: box.y, width: SPAN, height: 20 };
	const png = await page.screenshot({ clip, scale: "css" });
	const { data, info } = await sharp(png)
		.raw()
		.toBuffer({ resolveWithObject: true });
	const at = (x: number, y: number) => (y * info.width + x) * info.channels;
	const background = [data[0], data[1], data[2]];
	const inked = (x: number) => {
		for (let y = 0; y < info.height; y += 1) {
			const offset = at(x, y);
			const distance = [0, 1, 2].reduce(
				(sum, channel) =>
					sum + Math.abs(data[offset + channel] - background[channel]),
				0,
			);
			if (distance > INK) return true;
		}
		return false;
	};
	let right = info.width - 4;
	while (right >= 0 && !inked(right)) right -= 1;
	let left = right;
	for (let x = right - 1, gap = 0; x >= 0 && gap <= GAP; x -= 1) {
		gap = inked(x) ? 0 : gap + 1;
		if (!gap) left = x;
	}
	if (right >= 0)
		return { x: clip.x + (left * clip.width) / info.width, y: box.y + 10 };
	throw new Error("no marker ink left of the first item");
};

export const hoverBeside = async (
	page: Page,
	point: { x: number; y: number },
) => {
	await page.mouse.move(point.x, point.y + 200);
	await page.mouse.move(point.x, point.y, { steps: 2 });
	await settleFrames(page);
	return handleTarget(page);
};

export const edgeAction = async (
	page: Page,
	point: () => Promise<{ x: number; y: number }>,
	type: string,
	action: string,
) => {
	const target = await hoverBeside(page, await point());
	if (target?.type !== type)
		throw new Error(`the edge handle targets ${target?.type}, not ${type}`);
	await chooseBlockAction(page, action);
};
