import type { Locator } from "@playwright/test";
import sharp from "sharp";
import { settleFrames } from "./editor";

type Rgb = [number, number, number];

const RING: Record<"light" | "dark", Rgb> = {
	light: [0x8e, 0x7a, 0x48],
	dark: [0xf1, 0xc4, 0x70],
};

const TOLERANCE = 60;
const INSET = 16;

const SOLID_RUN = 3;

const matches = (data: Buffer, offset: number, color: Rgb) =>
	color.reduce(
		(sum, channel, index) => sum + Math.abs(data[offset + index] - channel),
		0,
	) <= TOLERANCE;

const share = async (buffer: Buffer, color: Rgb, across: "x" | "y") => {
	const { data, info } = await sharp(buffer)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const lines = across === "x" ? info.height : info.width;
	const depth = across === "x" ? info.width : info.height;
	let solid = 0;
	for (let line = 0; line < lines; line += 1) {
		let run = 0;
		let longest = 0;
		for (let step = 0; step < depth; step += 1) {
			const [x, y] = across === "x" ? [step, line] : [line, step];
			run = matches(data, (y * info.width + x) * info.channels, color)
				? run + 1
				: 0;
			longest = Math.max(longest, run);
		}
		if (longest >= SOLID_RUN) solid += 1;
	}
	return lines ? solid / lines : 0;
};

const ringBox = (target: Locator) =>
	target.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const after = getComputedStyle(element, "::after");
		return {
			left: box.left + Number.parseFloat(after.left),
			right: box.right - Number.parseFloat(after.right),
			top: box.top + Number.parseFloat(after.top),
			bottom: box.bottom - Number.parseFloat(after.bottom),
		};
	});

const FROM_EDGE = 200;

const bring = (target: Locator, side: Side) =>
	target.evaluate(
		(element, { side, gap }) => {
			const box = element.getBoundingClientRect();
			const shift =
				side === "top"
					? box.top - gap
					: side === "bottom"
						? box.bottom - (innerHeight - gap)
						: (box.top + box.bottom - innerHeight) / 2;
			window.scrollBy({ top: shift, behavior: "instant" });
		},
		{ side, gap: FROM_EDGE },
	);

type Side = "left" | "right" | "top" | "bottom";

const BAND = 6;

const clipFor = (ring: Awaited<ReturnType<typeof ringBox>>, side: Side) => {
	const middle = Math.max(
		FROM_EDGE,
		Math.min((ring.top + ring.bottom) / 2, ring.bottom - FROM_EDGE),
	);
	const along = {
		x: ring.left + INSET,
		width: ring.right - ring.left - 2 * INSET,
	};
	const edge = {
		left: ring.left,
		right: ring.right - 2,
		top: ring.top,
		bottom: ring.bottom - 2,
	}[side];
	const start = Math.floor(edge) - 2;
	if (side === "left" || side === "right")
		return { x: start, y: middle - 20, width: BAND, height: 40 };
	return { ...along, y: start, height: BAND };
};

export const ringSides = async (target: Locator, theme: "light" | "dark") => {
	const page = target.page();
	const shares: Record<string, number> = {};
	for (const side of ["left", "right", "top", "bottom"] as const) {
		await bring(target, side);
		await settleFrames(page);
		const clip = clipFor(await ringBox(target), side);
		const across = side === "left" || side === "right" ? "x" : "y";
		shares[side] = await share(
			await page.screenshot({ clip }),
			RING[theme],
			across,
		);
	}
	return shares;
};
