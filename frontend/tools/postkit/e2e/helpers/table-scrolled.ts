import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { settleFrames } from "./editor";
import {
	chromeOverText,
	hitSpan,
	measureHovered,
	MIN_HIT,
	ROW_GRIP,
} from "./table-narrow-probe";
import { exactHit } from "./table-narrow-style";

const BLANK_SPREAD = 2;

type Edge = { left: number; top: number; bottom: number; clear: number };

export const scrollLeftOf = (table: Locator) =>
	table.evaluate((element) => element.closest(".table-scroll")!.scrollLeft);

const scrolledEdge = (table: Locator): Promise<Edge> =>
	table.evaluate((element) => {
		const scroller = element.closest(".table-scroll")!;
		const box = scroller.getBoundingClientRect();
		const clear = getComputedStyle(scroller).getPropertyValue(
			"--postkit-scroll-clear",
		);
		return {
			left: box.left + scroller.clientLeft,
			top: box.top + scroller.clientTop,
			bottom: box.top + scroller.clientTop + scroller.clientHeight,
			clear: parseFloat(clear) || 0,
		};
	});

const bandSpread = async (page: Page, edge: Edge) => {
	const hidden = await page.addStyleTag({
		content: ".postkit-chrome { visibility: hidden !important; }",
	});
	await settleFrames(page);
	const shot = await page.screenshot({
		clip: {
			x: edge.left,
			y: edge.top,
			width: edge.clear,
			height: edge.bottom - edge.top,
		},
	});
	await hidden.evaluate((node) => (node as Element).remove());
	await settleFrames(page);
	const { data, info } = await sharp(shot)
		.raw()
		.toBuffer({ resolveWithObject: true });
	let spread = 0;
	for (let at = 0; at < data.length; at += info.channels)
		for (let channel = 0; channel < 3; channel += 1)
			spread = Math.max(spread, Math.abs(data[at + channel] - data[channel]));
	return spread;
};

export const expectScrolledRowGrip = async (
	page: Page,
	table: Locator,
	label: string,
) => {
	expect(await scrollLeftOf(table), `${label} scrolled`).toBeGreaterThan(0);
	const edge = await scrolledEdge(table);
	const m = await measureHovered(page);
	const center = (m.rowGrip.left + m.rowGrip.right) / 2;
	expect(
		Math.abs(center - edge.left),
		`${label} row grip centered on the left edge`,
	).toBeLessThanOrEqual(1);
	const hit = await hitSpan(page, ROW_GRIP, "x", m.rowGrip);
	expect(hit.size, `${label} row grip hit`).toBeGreaterThanOrEqual(MIN_HIT);
	expect(
		edge.left + edge.clear,
		`${label} text clears the row grip hit area`,
	).toBeGreaterThanOrEqual((await exactHit(page, ROW_GRIP)).to);
	expect(await chromeOverText(page, table), `${label} chrome over text`).toBe(
		0,
	);
	expect(
		await bandSpread(page, edge),
		`${label} nothing painted in the clear zone`,
	).toBeLessThanOrEqual(BLANK_SPREAD);
	return { edge, hit: hit.size, center };
};
