import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

export type RawImage = { data: Buffer; width: number; height: number };

const CHANNEL_TOLERANCE = 12;
const MISMATCH_RATIO = 0.002;

type Comparison = {
	ratio: number;
	mismatched: number;
	sizeMatches: boolean;
};

const MARK = [255, 0, 255, 255];

const differs = (editor: RawImage, page: RawImage, x: number, y: number) => {
	if (x >= editor.width || x >= page.width) return true;
	if (y >= editor.height || y >= page.height) return true;
	const at = (y * editor.width + x) * 4;
	const other = (y * page.width + x) * 4;
	for (let channel = 0; channel < 4; channel += 1)
		if (
			Math.abs(editor.data[at + channel] - page.data[other + channel]) >
			CHANNEL_TOLERANCE
		)
			return true;
	return false;
};

const extent = (editor: RawImage, page: RawImage) => ({
	width: Math.max(editor.width, page.width),
	height: Math.max(editor.height, page.height),
});

export const compareRaw = (editor: RawImage, page: RawImage): Comparison => {
	const { width, height } = extent(editor, page);
	let mismatched = 0;
	for (let y = 0; y < height; y += 1)
		for (let x = 0; x < width; x += 1)
			if (differs(editor, page, x, y)) mismatched += 1;
	return {
		ratio: width * height ? mismatched / (width * height) : 0,
		mismatched,
		sizeMatches: editor.width === page.width && editor.height === page.height,
	};
};

export const withinTolerance = (comparison: Comparison) =>
	comparison.sizeMatches && comparison.ratio <= MISMATCH_RATIO;

export const diffImage = (editor: RawImage, page: RawImage): RawImage => {
	const { width, height } = extent(editor, page);
	const data = Buffer.alloc(width * height * 4);
	for (let y = 0; y < height; y += 1)
		for (let x = 0; x < width; x += 1) {
			const out = (y * width + x) * 4;
			if (differs(editor, page, x, y)) {
				data.set(MARK, out);
				continue;
			}
			const at = (y * editor.width + x) * 4;
			const grey = Math.round(
				(editor.data[at] + editor.data[at + 1] + editor.data[at + 2]) / 3,
			);
			data.set([grey, grey, grey, 64], out);
		}
	return { data, width, height };
};

export const writePng = async (image: RawImage, file: string) => {
	await mkdir(path.dirname(file), { recursive: true });
	await sharp(image.data, {
		raw: { width: image.width, height: image.height, channels: 4 },
	})
		.png({ compressionLevel: 3 })
		.toFile(file);
};
