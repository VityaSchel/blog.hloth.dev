import type { Page } from "@playwright/test";
import {
	BACKGROUND,
	capture,
	distance,
	pixel,
	type Box,
	type Rgb,
} from "./pixel-corners";

const PAINT_PAD = 3;

export const paintedBox = async (page: Page, box: Box): Promise<Box> => {
	const pad = PAINT_PAD;
	const raw = await capture(page, {
		x: box.x - pad,
		y: box.y - pad,
		width: box.width + 2 * pad,
		height: box.height + 2 * pad,
	});
	const s = raw.scale;
	const centerX = (pad + box.width / 2) * s;
	const centerY = (pad + box.height / 2) * s;
	const inside = pixel(raw, centerX, (pad + 2) * s);
	const edge = (sample: (index: number) => Rgb) => {
		const samples = Array.from({ length: 2 * pad * s }, (_, i) => sample(i));
		const index = samples.findIndex(
			(value) => distance(value, inside) <= BACKGROUND,
		);
		const delta = Math.round(index - pad * s);
		return index <= 0 || Math.abs(delta) > s ? 0 : delta / s;
	};
	const dx = edge((u) => pixel(raw, u, centerY));
	const dy = edge((w) => pixel(raw, centerX, w));
	return { ...box, x: box.x + dx, y: box.y + dy };
};
