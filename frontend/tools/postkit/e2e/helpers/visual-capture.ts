import type { Page } from "@playwright/test";
import sharp, { type OverlayOptions } from "sharp";
import { settleFrames } from "./editor";
import type { RawImage } from "./visual-diff";
import { VISUAL_HEIGHT, VISUAL_SCALE, type BlockBox } from "./visual-shots";

const scrollWhole = (y: number) => {
	window.scrollTo(0, y);
	if (!Number.isInteger(window.scrollY))
		window.scrollTo(0, Math.floor(window.scrollY));
};

const viewportShot = async (page: Page, top: number, height: number) => {
	await page.evaluate(scrollWhole, top);
	await settleFrames(page);
	const offset = top - (await page.evaluate(() => window.scrollY));
	return page.screenshot({
		clip: {
			x: 0,
			y: offset,
			width: page.viewportSize()!.width,
			height: Math.min(height, VISUAL_HEIGHT - offset),
		},
		animations: "disabled",
		caret: "hide",
	});
};

const region = async (
	page: Page,
	top: number,
	bottom: number,
): Promise<RawImage> => {
	const width = page.viewportSize()!.width * VISUAL_SCALE;
	const height = (bottom - top) * VISUAL_SCALE;
	const parts: OverlayOptions[] = [];
	for (let at = top; at < bottom; at += VISUAL_HEIGHT)
		parts.push({
			input: await viewportShot(page, at, bottom - at),
			left: 0,
			top: (at - top) * VISUAL_SCALE,
		});
	const canvas =
		parts.length === 1
			? sharp(parts[0].input as Buffer)
			: sharp({
					create: { width, height, channels: 4, background: "#000000" },
				}).composite(parts);
	const { data, info } = await canvas
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height };
};

const crop = (source: RawImage, top: number, box: BlockBox): RawImage => {
	const edge = (value: number, limit: number) =>
		Math.max(0, Math.min(limit, Math.round(value * VISUAL_SCALE)));
	const left = edge(box.x, source.width);
	const right = edge(box.x + box.width, source.width);
	const upper = edge(box.y - top, source.height);
	const lower = edge(box.y + box.height - top, source.height);
	const width = right - left;
	const height = lower - upper;
	const data = Buffer.alloc(width * height * 4);
	for (let row = 0; row < height; row += 1)
		source.data.copy(
			data,
			row * width * 4,
			((upper + row) * source.width + left) * 4,
			((upper + row) * source.width + right) * 4,
		);
	return { data, width, height };
};

const chunks = (boxes: BlockBox[]) => {
	const groups: BlockBox[][] = [];
	for (const box of boxes) {
		const group = groups.at(-1);
		const top = group ? Math.min(...group.map((member) => member.y)) : 0;
		if (group && box.y + box.height - top <= VISUAL_HEIGHT) group.push(box);
		else groups.push([box]);
	}
	return groups;
};

export const shootBlocks = async (page: Page, boxes: BlockBox[]) => {
	const shots = new Map<BlockBox, RawImage>();
	for (const group of chunks([...boxes].sort((a, b) => a.y - b.y))) {
		const top = Math.floor(Math.min(...group.map((box) => box.y)));
		const bottom = Math.ceil(
			Math.max(...group.map((box) => box.y + box.height)),
		);
		const source = await region(page, top, bottom);
		for (const box of group) shots.set(box, crop(source, top, box));
	}
	return shots;
};

const STABLE_TRIES = 6;

const repaintImages = async (target: Page) => {
	const hidden = await target.addStyleTag({
		content: "img { visibility: hidden !important; }",
	});
	await settleFrames(target);
	await hidden.evaluate((node) => (node as Element).remove());
	await settleFrames(target);
};

export const stableShot = async (target: Page, box: BlockBox) => {
	await repaintImages(target);
	let shot = (await shootBlocks(target, [box])).get(box)!;
	for (let attempt = 0; attempt < STABLE_TRIES; attempt += 1) {
		await settleFrames(target);
		const next = (await shootBlocks(target, [box])).get(box)!;
		if (next.data.equals(shot.data)) return next;
		shot = next;
	}
	return shot;
};
