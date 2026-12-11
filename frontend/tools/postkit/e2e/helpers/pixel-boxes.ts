import type { Locator, Page } from "@playwright/test";
import type { Corner } from "./styles";
import { capture, distance, oriented, pixel, type Box } from "./pixel-corners";
import { settleAnimations } from "./settle";

const FILL = 20;

export const paintedBox = async (
	page: Page,
	target: Locator,
	margin = 6,
	faint = FILL,
	column?: number,
) => {
	await target.hover({ force: true });
	await settleAnimations(page);
	const box = (await target.boundingBox())!;
	const area: Box = {
		x: box.x - margin,
		y: box.y - margin,
		width: box.width + margin * 2,
		height: box.height + margin * 2,
	};
	const raw = await capture(page, area);
	const background = pixel(raw, 1, raw.height / 2);
	const middleRow = Array.from({ length: raw.width }, (_, x) =>
		distance(pixel(raw, x, raw.height / 2), background),
	);
	const middleColumn = Array.from({ length: raw.height }, (_, y) =>
		distance(
			pixel(
				raw,
				column === undefined ? raw.width / 2 : (margin + column) * raw.scale,
				y,
			),
			background,
		),
	);
	const extent = (deltas: number[]) => {
		const threshold = Math.min(Math.max(...deltas) / 2, faint);
		const first = deltas.findIndex((delta) => delta >= threshold);
		const last =
			deltas.length -
			1 -
			[...deltas].reverse().findIndex((delta) => delta >= threshold);
		return { first, last };
	};
	const across = extent(middleRow);
	const down = extent(middleColumn);
	const round = (value: number) => Math.round(value * 100) / 100;
	const s = raw.scale;
	return {
		left: round(area.x + across.first / s),
		right: round(area.x + (across.last + 1) / s),
		top: round(area.y + down.first / s),
		bottom: round(area.y + (down.last + 1) / s),
		width: round((across.last + 1 - across.first) / s),
		height: round((down.last + 1 - down.first) / s),
	};
};

export const paintedArc = async (
	page: Page,
	target: Locator,
	corner: Corner,
	reach: number,
) => {
	const box = (await target.boundingBox())!;
	const raw = await capture(page, box);
	const at = oriented(raw, corner);
	const s = raw.scale;
	const outside = at(0, 0);
	const deltas = Array.from({ length: Math.ceil(reach * s) }, (_, t) =>
		distance(at(t, t), outside),
	);
	const threshold = Math.min(Math.max(...deltas) / 2, FILL);
	const arc = deltas.findIndex((delta) => delta >= threshold);
	return Math.round(((arc + 0.5) / s) * 100) / 100;
};

export const labelStarts = async (panel: Locator) => {
	const labels = await panel.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const style = getComputedStyle(element);
		const inner =
			box.left +
			parseFloat(style.borderLeftWidth) +
			parseFloat(style.paddingLeft);
		return Array.from(
			element.querySelectorAll(".postkit-field-label"),
			(label) => {
				const range = document.createRange();
				range.selectNodeContents(label);
				return {
					name: label.textContent?.trim() ?? "",
					inline: Boolean(label.closest(".is-inline")),
					x:
						Math.round((range.getBoundingClientRect().left - inner) * 100) /
						100,
				};
			},
		);
	});
	const starts = (inline: boolean) =>
		Object.fromEntries(
			labels
				.filter((label) => label.inline === inline)
				.map(({ name, x }) => [name, x]),
		);
	return { uppercase: starts(false), inline: starts(true) };
};
