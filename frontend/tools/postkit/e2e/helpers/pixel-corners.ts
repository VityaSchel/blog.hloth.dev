import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import type { Corner, Tier } from "./styles";
import { settleAnimations } from "./settle";
import { paintedBox } from "./pixel-painted";

export type Box = { x: number; y: number; width: number; height: number };
export type Raw = {
	data: Buffer;
	width: number;
	height: number;
	scale: number;
};
export type Rgb = [number, number, number];

type PixelCorner = {
	label: string;
	edgeX: number;
	edgeY: number;
	diagonal: number;
	radius: number;
};

export const BACKGROUND = 10;
const RING = 24;

const EPSILON = 0.01;

export const capture = async (page: Page, box: Box): Promise<Raw> => {
	const x = Math.floor(box.x);
	const y = Math.floor(box.y);
	const clip = {
		x,
		y,
		width: Math.ceil(box.x + box.width) - x,
		height: Math.ceil(box.y + box.height) - y,
	};
	const buffer = await page.screenshot({
		clip,
		scale: "device",
		animations: "disabled",
		caret: "hide",
	});
	const image = sharp(buffer);
	const full = await image.metadata();
	const scale = full.width / clip.width;
	const inner = (from: number, to: number, limit: number) => {
		const start = Math.ceil(from * scale - EPSILON);
		const end = Math.min(limit, Math.floor(to * scale + EPSILON));
		return [start, end - start];
	};
	const [left, width] = inner(box.x - x, box.x + box.width - x, full.width);
	const [top, height] = inner(box.y - y, box.y + box.height - y, full.height);
	const { data, info } = await image
		.extract({ left, top, width, height })
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height, scale };
};

export const pixel = (raw: Raw, x: number, y: number): Rgb => {
	const column = Math.max(0, Math.min(raw.width - 1, Math.round(x)));
	const row = Math.max(0, Math.min(raw.height - 1, Math.round(y)));
	const index = (row * raw.width + column) * 3;
	return [raw.data[index], raw.data[index + 1], raw.data[index + 2]];
};

export const distance = (a: Rgb, b: Rgb) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

const strongest = (samples: Rgb[], background: Rgb) =>
	Math.max(...samples.map((sample) => distance(sample, background)));

const crossing = (
	samples: Rgb[],
	background: Rgb,
	threshold = strongest(samples, background) / 2,
	from = 0,
) => {
	const index = samples.findIndex(
		(sample, at) => at >= from && distance(sample, background) >= threshold,
	);
	return index < 0 ? samples.length : index;
};

export const arcIndex = (diagonal: Rgb[], background: Rgb) => {
	const ring = diagonal.findIndex(
		(sample) => distance(sample, background) >= RING,
	);
	const from = ring < 0 ? 0 : ring;
	return diagonal.findIndex(
		(sample, index) =>
			index > from && distance(sample, background) <= BACKGROUND,
	);
};

export const oriented = (raw: Raw, corner: Corner) => {
	const [vertical, horizontal] = corner.split("-");
	return (u: number, w: number) =>
		pixel(
			raw,
			horizontal === "left" ? u : raw.width - 1 - u,
			vertical === "top" ? w : raw.height - 1 - w,
		);
};

export const measureCorner = async (
	page: Page,
	label: string,
	surface: Locator,
	control: Locator,
	corner: Corner,
	tier: Tier,
): Promise<PixelCorner> => {
	const trigger =
		(await control.getAttribute("role")) === "menuitem" &&
		(await control.getAttribute("aria-haspopup")) !== null;
	if (trigger) {
		await page.mouse.move(0, 0);
		await control.focus();
	} else await control.hover({ force: true });
	await settleAnimations(page);
	const outer = (await surface.boundingBox())!;
	const inner = (await control.boundingBox())!;
	const raw = await capture(page, await paintedBox(page, outer));
	const [vertical, horizontal] = corner.split("-");
	const insetX =
		horizontal === "left"
			? inner.x - outer.x
			: outer.x + outer.width - inner.x - inner.width;
	const insetY =
		vertical === "top"
			? inner.y - outer.y
			: outer.y + outer.height - inner.y - inner.height;
	const at = oriented(raw, corner);
	const s = raw.scale;
	const middle = (insetY + inner.height / 2) * s;
	const background = at((tier.padding / 2) * s, middle);
	const reach = (inset: number) =>
		Array.from({ length: Math.ceil((inset + 4) * s) }, (_, index) => index);
	const row = reach(insetX).map((u) => at(u, middle));
	const column = reach(insetY).map((w) => at((insetX + tier.control) * s, w));
	const diagonal = reach(Math.max(insetX, insetY) + tier.control).map((t) =>
		at(t, t),
	);
	const arc = arcIndex(diagonal, background);
	const fill = Math.min(
		strongest(row, background),
		strongest(column, background),
	);
	const painted = crossing(diagonal, background, fill / 2, Math.max(arc, 0));
	const round = (value: number) => Math.round(value * 100) / 100;
	return {
		label,
		edgeX: round(crossing(row, background) / s),
		edgeY: round(crossing(column, background) / s),
		diagonal: round((Math.SQRT2 * (painted - arc)) / s),
		radius: round(arc / s / (1 - Math.SQRT1_2)),
	};
};

export const expectPixelConcentric = (measured: PixelCorner, tier: Tier) => {
	const { label, edgeX, edgeY, diagonal, radius } = measured;
	const bend = (Math.SQRT2 - 1) * (tier.padding + tier.control - tier.radius);
	const expected = (edgeX + edgeY) / 2 + bend;
	expect(
		{
			label,
			edgeX: Math.abs(edgeX - tier.padding) <= 1,
			edgeY: Math.abs(edgeY - tier.padding) <= 1,
			diagonal: Math.abs(diagonal - expected) <= 1,
			radius: Math.abs(radius - tier.radius) <= 1.5,
		},
		JSON.stringify(measured),
	).toEqual({
		label,
		edgeX: true,
		edgeY: true,
		diagonal: true,
		radius: true,
	});
};
