import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildSwift } from "../hdr/build";
import { run } from "../toolchain";

const pixelsSource = fileURLToPath(new URL("./pixels.swift", import.meta.url));

export type Rendition = {
	width: number;
	height: number;
	bits: number;
	pixels: string;
	icc: string;
	headroom?: number;
};

export type GainMap = { data: string; bytes: number; metadata: string };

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

const MP_IMAGE = /^MPImage\d+$/;

const embeddedStreams = async (file: string) => {
	const { stdout } = await run([
		"exiftool",
		"-j",
		"-G1",
		"-n",
		"-MPF:all",
		file,
	]);
	const record = (JSON.parse(stdout || "[{}]")[0] ?? {}) as Record<
		string,
		unknown
	>;
	const names = Object.keys(record)
		.map((key) => key.slice(key.indexOf(":") + 1))
		.filter((name) => MP_IMAGE.test(name));
	const streams: string[] = [];
	for (const name of names) {
		const child = Bun.spawn(["exiftool", "-b", `-${name}`, file]);
		const bytes = new Uint8Array(
			await new Response(child.stdout).arrayBuffer(),
		);
		await child.exited;
		streams.push(`${name}:${sha256(bytes)}`);
	}
	return streams;
};

export const pixelReport = async (file: string): Promise<PixelReport> => ({
	...(await imageIo(file)),
	sharp: await sharpPixels(file),
	streams: await embeddedStreams(file),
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
