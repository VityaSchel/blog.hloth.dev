import sharp from "sharp";
import { injectGainMap } from "./inject";

export const sdrAvif = async (width = 96, height = 64): Promise<Uint8Array> => {
	const raw = Buffer.alloc(width * height * 3);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const offset = (y * width + x) * 3;
			raw[offset] = Math.round((x * 255) / width);
			raw[offset + 1] = Math.round((y * 255) / height);
			raw[offset + 2] = 128;
		}
	const encoded = await sharp(raw, { raw: { width, height, channels: 3 } })
		.avif({ quality: 60 })
		.toBuffer();
	return new Uint8Array(encoded);
};

export const gainMapAvif = async (
	width?: number,
	height?: number,
	alternate?: [number, number],
) => injectGainMap(await sdrAvif(width, height), alternate);

if (import.meta.main) {
	const [output, width, height] = process.argv.slice(2);
	if (!output) throw new Error("usage: fixture.ts <out.avif> [width] [height]");
	await Bun.write(
		output,
		await gainMapAvif(Number(width ?? 96), Number(height ?? 64)),
	);
	console.log(`wrote ${output}`);
}
