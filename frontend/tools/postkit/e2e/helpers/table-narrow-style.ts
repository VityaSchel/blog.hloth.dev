import { expect, type Locator, type Page } from "@playwright/test";
import {
	ADD_COLUMN_SELECTOR,
	COLUMN_GRIP,
	ROW_GRIP,
} from "./table-narrow-probe";

const GUTTER_BELOW = 808;
const GUTTER = 40;

export const exactHit = (page: Page, css: string) =>
	page.evaluate((selector) => {
		const element = document.querySelector(selector)!;
		const box = element.getBoundingClientRect();
		const own = getComputedStyle(element);
		const before = getComputedStyle(element, "::before");
		const left =
			box.left + parseFloat(own.borderLeftWidth) + parseFloat(before.left);
		const right = left + parseFloat(before.width);
		const round = (value: number) => Math.round(value * 100) / 100;
		const from = round(Math.min(box.left, left));
		const to = round(Math.max(box.right, right));
		return { width: round(to - from), from, to };
	}, css);

export const expectGutter = async (page: Page, table: Locator) => {
	const width = page.viewportSize()!.width;
	const left = (await table.boundingBox())!.x;
	if (width < GUTTER_BELOW)
		expect(left, `40 px gutter at ${width}`).toBeGreaterThanOrEqual(GUTTER);
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
		"no sideways page scroll",
	).toBe(width);
};

export const expectGripLook = async (page: Page) => {
	const look = await page.evaluate(
		([row, column]) => {
			const html = getComputedStyle(document.documentElement).backgroundColor;
			const body = getComputedStyle(document.body).backgroundColor;
			const surface = html === "rgba(0, 0, 0, 0)" ? body : html;
			const read = (selector: string) => {
				const element = document.querySelector(selector)!;
				const style = getComputedStyle(element);
				const box = element.getBoundingClientRect();
				return {
					background: style.backgroundColor,
					border: `${style.borderTopWidth} ${style.borderTopStyle}`,
					width: box.width,
					height: box.height,
				};
			};
			return { surface, row: read(row), column: read(column) };
		},
		[ROW_GRIP, COLUMN_GRIP] as const,
	);
	for (const grip of [look.row, look.column]) {
		expect(grip.background, "grip surface").toBe(look.surface);
		expect(grip.border, "grip border").toBe("1px solid");
	}
	expect(look.row.width).toBeCloseTo(14, 0);
	expect(look.row.height).toBeCloseTo(22, 0);
	expect(look.column.width).toBeCloseTo(22, 0);
	expect(look.column.height).toBeCloseTo(14, 0);
	return look;
};

export const plusClearance = (table: Locator) =>
	table.evaluate((element, selector) => {
		const svg = document.querySelector(`${selector} svg`);
		if (!svg) return Infinity;
		const box = svg.getBoundingClientRect();
		const center = (box.top + box.bottom) / 2;
		const borders = Array.from((element as HTMLTableElement).rows).flatMap(
			(row) => {
				const rect = row.getBoundingClientRect();
				return [rect.top, rect.bottom];
			},
		);
		return Math.min(...borders.map((edge) => Math.abs(edge - center)));
	}, ADD_COLUMN_SELECTOR);
