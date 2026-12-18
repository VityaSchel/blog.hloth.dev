import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildSwift } from "../hdr/build";
import { run } from "../toolchain";
import { concat } from "./strip/bytes";
import { gainMapsIn } from "./strip/jpeg";
import { parseJpeg, pixelsOf } from "./strip/jpeg-segments";

const pixelsSource = fileURLToPath(new URL("./pixels.swift", import.meta.url));

export type Rendition = {
	width: number;
	height: number;
	bits: number;
	pixels: string;
	icc: string;
	headroom?: number;
};

export type GainMap = {
	data: string;
	bytes: number;
	metadata: Record<string, unknown>;
};

export type PixelReport = {
	type: string;
	images: number;
	orientation: number;
	image: Rendition;
	hdr?: Rendition;
	appleGainMap?: GainMap;
	isoGainMap?: GainMap;
	sharp: string | null;
	streams: string[];
};

const sha256 = (bytes: Uint8Array) =>
	createHash("sha256").update(bytes).digest("hex");

const imageIo = async (file: string) => {
	const binary = await buildSwift(pixelsSource);
	const { stdout, stderr, code } = await run([binary, file]);
	if (code !== 0)
		throw new Error(`postkit: macOS can't decode ${file}: ${stderr.trim()}`);
	return JSON.parse(stdout) as Omit<PixelReport, "sharp" | "streams">;
};

const sharpPixels = async (file: string) => {
	try {
		return sha256(await sharp(file).raw().toBuffer());
	} catch {
		return null;
	}
};

const jpegStreams = (bytes: Uint8Array) => {
	if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return [];
	const primary = parseJpeg(bytes);
	return [primary, ...gainMapsIn(bytes, primary).map(({ image }) => image)].map(
		(image) => sha256(concat(...pixelsOf(image))),
	);
};

export const pixelReport = async (file: string): Promise<PixelReport> => ({
	...(await imageIo(file)),
	sharp: await sharpPixels(file),
	streams: jpegStreams(await Bun.file(file).bytes()),
});

const flatten = (value: unknown, prefix = ""): [string, string][] =>
	value !== null && typeof value === "object"
		? Object.entries(value).flatMap(([key, inner]) =>
				flatten(inner, prefix ? `${prefix}.${key}` : key),
			)
		: [[prefix, JSON.stringify(value)]];

export const differences = (before: PixelReport, after: PixelReport) => {
	const left = new Map(flatten(before));
	const right = new Map(flatten(after));
	return [...new Set([...left.keys(), ...right.keys()])].filter(
		(key) => left.get(key) !== right.get(key),
	);
};
