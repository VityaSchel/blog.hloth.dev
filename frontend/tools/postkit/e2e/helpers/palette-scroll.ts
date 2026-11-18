import { expect, type Locator, type Page } from "@playwright/test";
import { expectCornerBoth } from "./pixel-panels";
import { MENU_TIER } from "./styles";
import { settleFrames } from "./editor";

const LIST = "[data-postkit-palette-list]";
const SELECTED = '[data-slot="palette-row"][data-selected]';

export const settledScroll = (list: Locator) =>
	list.evaluate(
		(element) =>
			new Promise<number>((resolve) => {
				let last = -1;
				let stable = 0;
				const tick = () => {
					stable = element.scrollTop === last ? stable + 1 : 0;
					last = element.scrollTop;
					if (stable >= 20) resolve(last);
					else requestAnimationFrame(tick);
				};
				requestAnimationFrame(tick);
			}),
	);

export const paletteList = (palette: Locator) => palette.locator(LIST);

export const selectedRow = (palette: Locator) => palette.locator(SELECTED);

export const paletteRows = (palette: Locator) =>
	palette.locator('[data-slot="palette-row"]');

export const rowLabels = (palette: Locator) =>
	paletteRows(palette).evaluateAll((rows) =>
		rows.map((row) => (row as HTMLElement).dataset.value!),
	);

export const scrollRange = (list: Locator) =>
	list.evaluate((element) => element.scrollHeight - element.clientHeight);

export const scrollListTo = async (list: Locator, top: number) => {
	await list.evaluate((element, y) => element.scrollTo({ top: y }), top);
	return settledScroll(list);
};

export const wheelList = async (page: Page, list: Locator, delta: number) => {
	await list.hover();
	const { notch, start } = await list.evaluate((element) => ({
		notch: element.clientHeight / 2,
		start: element.scrollTop,
	}));
	const step = Math.sign(delta) * Math.min(Math.abs(delta), notch);
	let moved = 0;
	let position = start;
	while (Math.abs(moved) < Math.abs(delta)) {
		await page.mouse.wheel(0, step);
		const next = await settledScroll(list);
		if (next === position) break;
		moved = next - start;
		position = next;
	}
	return position;
};

export const selectedInView = (palette: Locator) =>
	palette.evaluate(
		(element, [list, selected]) => {
			const view = element.querySelector(list)!.getBoundingClientRect();
			const row = element.querySelector(selected)?.getBoundingClientRect();
			return (
				!!row && row.top >= view.top - 0.5 && row.bottom <= view.bottom + 0.5
			);
		},
		[LIST, SELECTED] as const,
	);

export const expectHoveredBottomRow = async (
	page: Page,
	label: string,
	palette: Locator,
) => {
	const view = (await paletteList(palette).boundingBox())!;
	await page.mouse.move(view.x + view.width / 2, view.y + view.height - 2);
	const row = palette.locator(SELECTED);
	await expect(row).toHaveCount(1);
	expect(await selectedInView(palette), `${label}: row clipped`).toBe(true);
	for (const corner of ["bottom-left", "bottom-right"] as const)
		await expectCornerBoth(
			page,
			`${label} ${corner}`,
			palette,
			row,
			SELECTED,
			corner,
			MENU_TIER,
		);
};

export const walkPalette = async (
	page: Page,
	palette: Locator,
	key: string,
	times: number,
) => {
	const seen: string[] = [];
	for (let step = 0; step < times; step += 1) {
		await page.keyboard.press(key);
		await settledScroll(paletteList(palette));
		expect(await selectedInView(palette), `${key} ${step}`).toBe(true);
		seen.push((await selectedRow(palette).getAttribute("data-value")) ?? "");
	}
	return seen;
};

export const slashPick = async (page: Page, label: string) => {
	await page.keyboard.type(`/${label.toLowerCase()}`);
	const palette = page.getByRole("dialog", { name: "Insert" });
	await expect(palette).toBeVisible();
	await expect(palette.getByRole("option", { selected: true })).toContainText(
		label,
	);
	await page.keyboard.press("Enter");
	await expect(palette).toHaveCount(0);
	await settleFrames(page);
};
