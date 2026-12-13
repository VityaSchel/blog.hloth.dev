import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { inputsRoot } from "./serial-uploads";

const run = promisify(execFile);

export const CLIP_FRAMES = 30;
export const CLIP_RATE = 10;
const [WIDTH, HEIGHT] = [640, 360];
const FONT = "/System/Library/Fonts/Supplemental/Arial.ttf";
const BITS = 6;
const CELLS = BITS + 2;
const CELL = { width: 64, height: 56, gap: 8, top: 280 };
const ROW_LEFT = (WIDTH - CELLS * CELL.width - (CELLS - 1) * CELL.gap) / 2;

const cellLeft = (cell: number) => ROW_LEFT + cell * (CELL.width + CELL.gap);

const cellsOf = (frame: number) => [
	true,
	...Array.from({ length: BITS }, (_, bit) => ((frame >> bit) & 1) === 1),
	false,
];

const drawCells = (frame: number) =>
	cellsOf(frame).flatMap((on, cell) => [
		"-fill",
		on ? "white" : "black",
		"-draw",
		`rectangle ${cellLeft(cell)},${CELL.top} ${cellLeft(cell) + CELL.width - 1},${CELL.top + CELL.height - 1}`,
	]);

const drawFrame = (frame: number, file: string) =>
	run("magick", [
		...["-size", `${WIDTH}x${HEIGHT}`, "xc:gray30", "-font", FONT],
		...["-fill", "white", "-pointsize", "150", "-gravity", "north"],
		...["-annotate", "+0+40", String(frame).padStart(2, "0")],
		...["-gravity", "northwest", ...drawCells(frame)],
		...["-depth", "16", file],
	]);

const ENCODES = {
	sdr: [
		...["-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p"],
		...["-fflags", "+bitexact", "-flags:v", "+bitexact"],
	],
	pq: [
		"-vf",
		"scale=out_color_matrix=bt2020:out_range=tv,format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv",
		...["-c:v", "libx265", "-tag:v", "hvc1"],
		...["-x265-params", "log-level=error"],
	],
} as const;

export type ClipKind = keyof typeof ENCODES;

export const buildCountingClip = async (kind: ClipKind) => {
	const directory = path.join(inputsRoot, `frame-clip-${kind}`);
	const clip = path.join(directory, `counting-${kind}.mp4`);
	if (existsSync(clip)) return clip;
	await mkdir(directory, { recursive: true });
	for (let frame = 0; frame < CLIP_FRAMES; frame += 1)
		await drawFrame(
			frame,
			path.join(directory, `frame${String(frame).padStart(2, "0")}.png`),
		);
	await run("ffmpeg", [
		...["-v", "error", "-y", "-framerate", String(CLIP_RATE)],
		...["-i", path.join(directory, "frame%02d.png"), ...ENCODES[kind], clip],
	]);
	return clip;
};

const lumaAt = (
	data: Buffer,
	width: number,
	channels: number,
	x: number,
	y: number,
) => {
	const index = (Math.round(y) * width + Math.round(x)) * channels;
	return (data[index] + data[index + 1] + data[index + 2]) / 3;
};

export type Box = { x: number; y: number; width: number; height: number };

export const frameCodeOf = async (picture: Buffer, box?: Box) => {
	const image = sharp(picture).removeAlpha();
	const { width = 0, height = 0 } = await image.metadata();
	const area = box ?? { x: 0, y: 0, width, height };
	const { data, info } = await image
		.raw()
		.toBuffer({ resolveWithObject: true });
	const sample = (cell: number) => {
		const x = area.x + ((cellLeft(cell) + CELL.width / 2) / WIDTH) * area.width;
		const y = area.y + ((CELL.top + CELL.height / 2) / HEIGHT) * area.height;
		return lumaAt(data, info.width, info.channels, x, y);
	};
	const [white, black] = [sample(0), sample(CELLS - 1)];
	const middle = (white + black) / 2;
	let frame = 0;
	for (let bit = 0; bit < BITS; bit += 1)
		if (sample(bit + 1) > middle) frame |= 1 << bit;
	return { frame, contrast: white - black };
};

export const containedBox = (
	element: Box,
	videoWidth: number,
	videoHeight: number,
): Box => {
	const scale = Math.min(
		element.width / videoWidth,
		element.height / videoHeight,
	);
	const [width, height] = [videoWidth * scale, videoHeight * scale];
	return {
		x: (element.width - width) / 2,
		y: (element.height - height) / 2,
		width,
		height,
	};
};
