import { expect, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { galleryDirectory } from "./paths";
import { settleFrames } from "./editor";

export type ItemMetric = {
	padding: string;
	fontSize: string;
	fontFamily: string;
};

export const bodyFont = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.body).fontFamily);

export const itemMetrics = (scope: Locator, selector: string) =>
	scope.evaluate(
		(element, css): ItemMetric[] =>
			Array.from(element.querySelectorAll<HTMLElement>(css)).map((item) => {
				const style = getComputedStyle(item);
				return {
					padding: style.padding,
					fontSize: style.fontSize,
					fontFamily: style.fontFamily,
				};
			}),
		selector,
	);

export const surfaceRadii = (scope: Locator, selector: string) =>
	scope.evaluate((element, css) => {
		const style = getComputedStyle(element);
		return {
			container: style.borderRadius,
			padding: style.padding,
			controls: Array.from(
				new Set(
					Array.from(element.querySelectorAll<HTMLElement>(css)).map(
						(control) => getComputedStyle(control).borderRadius,
					),
				),
			),
		};
	}, selector);

export const unique = <T>(values: T[]) => Array.from(new Set(values));

type ButtonMetric = ItemMetric & {
	label: string;
	width: string;
	height: string;
};

export const buttonMetrics = (scope: Locator) =>
	scope.evaluate((element): ButtonMetric[] =>
		Array.from(element.querySelectorAll<HTMLElement>("button")).map(
			(button) => {
				const style = getComputedStyle(button);
				return {
					label: button.getAttribute("aria-label") ?? "",
					padding: style.padding,
					fontSize: style.fontSize,
					fontFamily: style.fontFamily,
					width: style.width,
					height: style.height,
				};
			},
		),
	);

export type Tier = {
	radius: number;
	padding: number;
	control: number;
	height: number;
};

export const MENU_TIER: Tier = {
	radius: 10,
	padding: 4,
	control: 6,
	height: 32,
};
export const PANEL_TIER: Tier = {
	radius: 10,
	padding: 6,
	control: 6,
	height: 32,
};

export type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

type Geometry = Tier & {
	dx: number;
	dy: number;
	diagonal: number;
	index: number;
};

export const geometry = (
	scope: Locator,
	control: string,
	corner: Corner = "top-left",
): Promise<Geometry> =>
	scope.evaluate(
		(element, [css, where]) => {
			const [vertical, horizontal] = where.split("-");
			const box = element.getBoundingClientRect();
			const round = (value: number) => Math.round(value * 100) / 100;
			const [nearest] = Array.from(element.querySelectorAll(css))
				.map((target, index) => {
					const rect = target.getBoundingClientRect();
					const dx =
						horizontal === "left"
							? rect.left - box.left
							: box.right - rect.right;
					const dy =
						vertical === "top" ? rect.top - box.top : box.bottom - rect.bottom;
					return { target, index, rect, dx, dy };
				})
				.filter(({ rect }) => rect.width > 0 && rect.height > 0)
				.sort((a, b) => Math.max(a.dx, a.dy) - Math.max(b.dx, b.dy));
			const property = `border-${vertical}-${horizontal}-radius`;
			const radius = parseFloat(
				getComputedStyle(element).getPropertyValue(property),
			);
			const inner = parseFloat(
				getComputedStyle(nearest.target).getPropertyValue(property),
			);
			const bend = 1 - Math.SQRT1_2;
			return {
				radius,
				padding: parseFloat(getComputedStyle(element).paddingTop),
				control: inner,
				height: round(nearest.rect.height),
				index: nearest.index,
				dx: round(nearest.dx),
				dy: round(nearest.dy),
				diagonal: round(
					Math.hypot(
						nearest.dx + (inner - radius) * bend,
						nearest.dy + (inner - radius) * bend,
					),
				),
			};
		},
		[control, corner] as const,
	);

export const expectConcentric = (
	label: string,
	measured: Geometry,
	tier: Tier,
) => {
	const { radius, padding, control, height } = measured;
	expect({ label, radius, padding, control, height }).toEqual({
		label,
		...tier,
	});
	expect(
		Math.abs(measured.dx - measured.dy),
		`${label}: edge margins ${measured.dx}/${measured.dy}`,
	).toBeLessThanOrEqual(1);
	expect(
		Math.abs(measured.dx - tier.padding),
		`${label}: edge margin ${measured.dx} vs padding ${tier.padding}`,
	).toBeLessThanOrEqual(1);
	expect(
		Math.abs(measured.diagonal - measured.dx),
		`${label}: diagonal ${measured.diagonal} vs edge ${measured.dx}`,
	).toBeLessThanOrEqual(1);
};

export const capture = async (target: Locator | Page, name: string) => {
	await mkdir(galleryDirectory, { recursive: true });
	await target.screenshot({
		path: path.join(galleryDirectory, `${name}.png`),
		animations: "disabled",
		caret: "hide",
		timeout: 8000,
	});
};

export const shootThemes = async (
	page: Page,
	target: Locator,
	name: string,
) => {
	await capture(target, `${name}-light@2x`);
	await page.emulateMedia({ colorScheme: "dark" });
	await settleFrames(page);
	await capture(target, `${name}-dark@2x`);
	await page.emulateMedia({ colorScheme: "light" });
};
