import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { settleFrames } from "./editor";
import { basePort, frontendRoot } from "./paths";

export type Region = { x: number; y: number; width: number; height: number };

type Pixel = { hue: number; chroma: number; saturation: number };

const HUE_BIN = 10;
const HUE_WINDOW = 20;
const MIN_CHROMA = 40;
const MIN_SATURATION = 0.25;

const pixelOf = (r: number, g: number, b: number): Pixel => {
	const max = Math.max(r, g, b);
	const chroma = max - Math.min(r, g, b);
	if (!chroma) return { hue: 0, chroma: 0, saturation: 0 };
	const sector =
		max === r
			? ((g - b) / chroma + 6) % 6
			: max === g
				? (b - r) / chroma + 2
				: (r - g) / chroma + 4;
	return { hue: sector * 60, chroma, saturation: chroma / max };
};

const vivid = (pixel: Pixel) =>
	pixel.chroma >= MIN_CHROMA && pixel.saturation >= MIN_SATURATION;

const hueDistance = (a: number, b: number) => {
	const delta = Math.abs(a - b) % 360;
	return Math.min(delta, 360 - delta);
};

export const pixelsOf = async (png: Buffer) => {
	const { data, info } = await sharp(png)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const pixels: Pixel[] = [];
	for (let i = 0; i < info.width * info.height * 3; i += 3)
		pixels.push(pixelOf(data[i], data[i + 1], data[i + 2]));
	return pixels;
};

export const dominantHue = (pixels: Pixel[]) => {
	const bins = new Map<number, number>();
	for (const pixel of pixels.filter(vivid)) {
		const bin = Math.floor(pixel.hue / HUE_BIN);
		bins.set(bin, (bins.get(bin) ?? 0) + 1);
	}
	const [bin, count] = [...bins].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
	return { hue: bin * HUE_BIN + HUE_BIN / 2, ratio: count / pixels.length };
};

export const hueRatio = (pixels: Pixel[], hue: number) =>
	pixels.filter(
		(pixel) => vivid(pixel) && hueDistance(pixel.hue, hue) <= HUE_WINDOW,
	).length / pixels.length;

export const regionOf = async (pieces: Locator, inset = 2): Promise<Region> => {
	const boxes = await pieces.evaluateAll((nodes) =>
		nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect),
	);
	const left = Math.min(...boxes.map((box) => box.left)) + inset;
	const top = Math.min(...boxes.map((box) => box.top)) + inset;
	const right = Math.max(...boxes.map((box) => box.right)) - inset;
	const bottom = Math.max(...boxes.map((box) => box.bottom)) - inset;
	return { x: left, y: top, width: right - left, height: bottom - top };
};

export const selectTextAcross = async (first: Locator, last: Locator) => {
	const end = await last.elementHandle();
	await expect
		.poll(() =>
			first.evaluate((start, stop) => {
				const selection = document.getSelection()!;
				if (selection.isCollapsed || !selection.containsNode(start, true))
					selection.setBaseAndExtent(start, 0, stop!, stop!.childNodes.length);
				return !window.__postkit!.view.state.selection.empty;
			}, end),
		)
		.toBe(true);
};

export const shootRegion = async (page: Page, region: Region, name: string) => {
	await page.mouse.move(page.viewportSize()!.width - 2, 2);
	await settleFrames(page);
	const engine = page.context().browser()?.browserType().name() ?? "chromium";
	const folder = path.join(
		frontendRoot,
		"test-results",
		String(basePort()),
		"selection-paint",
	);
	await mkdir(folder, { recursive: true });
	return page.screenshot({
		path: path.join(folder, `${name}-${engine}.png`),
		clip: region,
	});
};

const colorKey = (r: number, g: number, b: number) =>
	`${r >> 2},${g >> 2},${b >> 2}`;

export const colorShares = async (png: Buffer) => {
	const { data, info } = await sharp(png)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const counts = new Map<string, number>();
	const total = info.width * info.height;
	for (let i = 0; i < total * 3; i += 3) {
		const key = colorKey(data[i], data[i + 1], data[i + 2]);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const ranked = [...counts].sort((a, b) => b[1] - a[1]).map(([key]) => key);
	return {
		top: ranked[0],
		ranked,
		share: (key: string) => (counts.get(key) ?? 0) / total,
	};
};
