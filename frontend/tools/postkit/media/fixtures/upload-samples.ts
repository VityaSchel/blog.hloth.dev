import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSwift } from "../hdr/build";
import { runOrThrow } from "../toolchain";

export type UploadSample = {
	name: string;
	fileName: string;
	expect: "still" | "hdr" | "reject";
	files?: number;
	avif?: boolean;
};

export const UPLOAD_SAMPLES: UploadSample[] = [
	{ name: "Samsung JPEG", fileName: "samsung.jpg", expect: "still" },
	{
		name: "iPhone HDR JPEG",
		fileName: "iphone-hdr.jpg",
		expect: "hdr",
		files: 2,
	},
	{ name: "HEIC", fileName: "samsung.heic", expect: "still" },
	{ name: "HDR HEIC", fileName: "iphone-hdr.heic", expect: "hdr", files: 2 },
	{ name: "PNG", fileName: "screenshot.png", expect: "still" },
	{ name: "WebP", fileName: "photo.webp", expect: "still" },
	{ name: "GIF", fileName: "still.gif", expect: "still" },
	{ name: "animated GIF", fileName: "animated.gif", expect: "reject" },
	{
		name: "SDR AVIF",
		fileName: "web-ready.avif",
		expect: "still",
		avif: true,
	},
	{
		name: "gain-map AVIF",
		fileName: "gain-map.avif",
		expect: "hdr",
		files: 1,
		avif: true,
	},
	{
		name: "large AVIF with ICC, Exif and XMP",
		fileName: "large-meta.avif",
		expect: "still",
		avif: true,
	},
];

export const SAMPLE_FOLDER =
	process.env.POSTKIT_SAMPLES ??
	path.join(homedir(), "Downloads/release_hdrs_someday");

const SDR_SOURCE = "20230430_151605.jpeg";
const DISPLAY_P3 = "/System/Library/ColorSync/Profiles/Display P3.icc";
const HDR_SOURCE = "IMG_1223.jpg";

const hdrSampleSource = fileURLToPath(
	new URL("./hdr-sample.swift", import.meta.url),
);

const magick = (...args: string[]) => runOrThrow(["magick", ...args]);

export const buildUploadSamples = async (
	directory: string,
	avifs: { sdr: string; hdr: string },
): Promise<string[]> => {
	await mkdir(directory, { recursive: true });
	const at = (name: string) => path.join(directory, name);
	const original = (name: string) => path.join(SAMPLE_FOLDER, name);
	if (!existsSync(original(SDR_SOURCE)) || !existsSync(original(HDR_SOURCE)))
		throw new Error(`upload samples need ${SAMPLE_FOLDER}`);
	await copyFile(original(SDR_SOURCE), at("source-sdr.jpeg"));
	await copyFile(original(HDR_SOURCE), at("source-hdr.jpg"));
	await magick(
		at("source-sdr.jpeg"),
		"-resize",
		"1200x1200",
		at("samsung.jpg"),
	);
	await runOrThrow([
		"sips",
		"-s",
		"format",
		"heic",
		at("samsung.jpg"),
		"--out",
		at("samsung.heic"),
	]);
	const sampler = await buildSwift(hdrSampleSource);
	await runOrThrow([
		sampler,
		at("source-hdr.jpg"),
		at("iphone-hdr.jpg"),
		"1600",
		"jpeg",
	]);
	await runOrThrow([
		sampler,
		at("source-hdr.jpg"),
		at("iphone-hdr.heic"),
		"1600",
		"heic",
	]);
	await magick(at("samsung.jpg"), "-resize", "800x800", at("screenshot.png"));
	await magick(
		at("samsung.jpg"),
		"-resize",
		"800x800",
		"-quality",
		"80",
		at("photo.webp"),
	);
	await magick("-size", "320x200", "gradient:#3b82f6-#f97316", at("still.gif"));
	await magick(
		"-size",
		"160x100",
		"xc:#ef4444",
		"xc:#22c55e",
		"-delay",
		"20",
		"-loop",
		"0",
		at("animated.gif"),
	);
	await copyFile(avifs.sdr, at("web-ready.avif"));
	await magick(
		at("source-sdr.jpeg"),
		"-profile",
		DISPLAY_P3,
		at("source-meta.jpeg"),
	);
	await runOrThrow([
		"exiftool",
		"-q",
		"-overwrite_original",
		"-XMP-dc:Title=postkit sample",
		at("source-meta.jpeg"),
	]);
	await runOrThrow([
		"avifenc",
		"-s",
		"8",
		"-q",
		"70",
		at("source-meta.jpeg"),
		at("large-meta.avif"),
	]);
	await copyFile(avifs.hdr, at("gain-map.avif"));
	return UPLOAD_SAMPLES.map((sample) => at(sample.fileName));
};

if (import.meta.main) {
	const [directory, sdr, hdr] = Bun.argv.slice(2);
	console.log(
		JSON.stringify(await buildUploadSamples(directory, { sdr, hdr })),
	);
}
