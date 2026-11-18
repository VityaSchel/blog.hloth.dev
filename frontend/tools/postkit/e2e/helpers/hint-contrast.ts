import { expect, type Locator, type Page } from "@playwright/test";
import { palette } from "./real-openers";
import { eachTheme, type Theme } from "./visual-shots";

const HINT = "Type '/' for commands";

export const emptyCalloutHint = async (page: Page) => {
	const dialog = await palette(page);
	await dialog.getByRole("option", { name: /Callout/ }).click();
	await expect(dialog).toHaveCount(0);
	const hint = page.locator(
		'.postkit-content [data-component="Callout"] .postkit-placeholder-hint',
	);
	await expect(hint).toHaveCount(1);
	await expect(hint).toHaveAttribute("data-placeholder", HINT);
	return hint;
};

const measure = (hint: Locator) =>
	hint.evaluate((element) => {
		const canvas = document.createElement("canvas");
		canvas.width = 1;
		canvas.height = 1;
		const context = canvas.getContext("2d", { willReadFrequently: true })!;
		const rgba = (color: string) => {
			context.clearRect(0, 0, 1, 1);
			context.fillStyle = color;
			context.fillRect(0, 0, 1, 1);
			const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
			return [r, g, b, a / 255];
		};
		const over = (top: number[], bottom: number[]) =>
			[0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3]));
		const layers: number[][] = [];
		for (let node: Element | null = element; node; node = node.parentElement)
			layers.push(rgba(getComputedStyle(node).backgroundColor));
		const dark = matchMedia("(prefers-color-scheme: dark)").matches;
		const canvasColor = dark ? [18, 18, 18] : [255, 255, 255];
		const background = layers.reduceRight(
			(bottom, top) => over(top, bottom),
			canvasColor,
		);
		const ink = rgba(getComputedStyle(element, "::before").color);
		const text = over(ink, background);
		const channel = (value: number) => {
			const c = value / 255;
			return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
		};
		const luminance = ([r, g, b]: number[]) =>
			0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
		const [light, deep] = [luminance(text), luminance(background)].sort(
			(a, b) => b - a,
		);
		return {
			ratio: Math.round(((light + 0.05) / (deep + 0.05)) * 100) / 100,
			ink: getComputedStyle(element, "::before").color,
			background: background.map(Math.round),
			opaque: layers.some((layer) => layer[3] === 1),
		};
	});

export const hintContrasts = async (hint: Locator) => {
	const page = hint.page();
	const results: ({ theme: Theme } & Awaited<ReturnType<typeof measure>>)[] =
		[];
	await eachTheme(page, async (theme) => {
		results.push({ theme, ...(await measure(hint)) });
	});
	return results;
};
