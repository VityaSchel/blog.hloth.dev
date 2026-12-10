import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildSwift } from "../hdr/build";
import { runOrThrow } from "../toolchain";
import { renderIntents } from "./intents";

export type TaggedOriginals = {
	jpeg: string;
	png: string;
	heic: string;
	webp: string;
	avif: string;
	tiff: string;
	gif: string;
	ultraHdr: string;
	appleHeic: string;
};

const DISPLAY_P3 = "/System/Library/ColorSync/Profiles/Display P3.icc";

export const PERSONAL_TAGS = [
	"-GPSLatitude=48.8584",
	"-GPSLatitudeRef=N",
	"-GPSLongitude=2.2945",
	"-GPSLongitudeRef=E",
	"-GPSAltitude=35",
	"-Make=Postkit Test Camera",
	"-Model=PK-1",
	"-SerialNumber=PK-SERIAL-1234",
	"-LensSerialNumber=PK-LENS-5678",
	"-OwnerName=Private Person",
	"-Artist=Private Person",
	"-Copyright=Private Person",
	"-DateTimeOriginal=2024:05:06 07:08:09",
	"-XMP-dc:Creator=Private Person",
	"-XMP-photoshop:City=Private City",
	"-XMP-iptcCore:Location=Private Street",
];

export const CAPTURE_TAGS = [
	"-FNumber=1.8",
	"-ISO=250",
	"-FocalLength=6.8",
	"-Orientation#=6",
];

export const PNG_TAGS = [
	"-PNG:Author=Private Person",
	"-PNG:Comment=taken at home",
	"-PNG:Software=Private Editor",
	"-XMP-dc:Creator=Private Person",
];

const appleHeicSource = fileURLToPath(
	new URL("./apple-heic.swift", import.meta.url),
);

const tag = (file: string, tags: string[]) =>
	runOrThrow(["exiftool", "-q", "-overwrite_original", ...tags, file]);

const ultraHdr = async (directory: string, width: number, height: number) => {
	const intents = renderIntents(width, height);
	const sdr = path.join(directory, "sdr.rgba8888");
	const hdr = path.join(directory, "hdr.rgba1010102");
	const output = path.join(directory, "ultra-hdr.jpg");
	await Bun.write(sdr, intents.sdr);
	await Bun.write(hdr, intents.hdr);
	await runOrThrow(
		["ultrahdr_app", "-m", "0", "-p", hdr, "-y", sdr, "-a", "5", "-b", "3"]
			.concat(["-w", String(width), "-h", String(height)])
			.concat(["-t", "1", "-C", "1", "-c", "1", "-R", "1", "-z", output]),
	);
	return { output, sdr: intents.sdr };
};

export const buildTaggedOriginals = async (
	directory: string,
	width = 320,
	height = 240,
): Promise<TaggedOriginals> => {
	await mkdir(directory, { recursive: true });
	const at = (name: string) => path.join(directory, name);
	const files: TaggedOriginals = {
		jpeg: at("camera.jpg"),
		png: at("screenshot.png"),
		heic: at("phone.heic"),
		webp: at("photo.webp"),
		avif: at("photo.avif"),
		tiff: at("scan.tiff"),
		gif: at("still.gif"),
		ultraHdr: at("ultra-hdr.jpg"),
		appleHeic: at("apple.heic"),
	};
	const { sdr } = await ultraHdr(directory, width, height);
	const raw = { raw: { width, height, channels: 4 as const } };
	await sharp(sdr, raw)
		.withIccProfile(DISPLAY_P3)
		.jpeg({ quality: 90 })
		.toFile(files.jpeg);
	await sharp(sdr, raw).png().toFile(files.png);
	await sharp(sdr, raw).removeAlpha().tiff().toFile(files.tiff);
	await sharp(sdr, raw).gif().toFile(files.gif);
	await sharp(sdr, raw).webp({ quality: 90 }).toFile(files.webp);
	await runOrThrow([
		"sips",
		"-s",
		"format",
		"heic",
		files.jpeg,
		"--out",
		files.heic,
	]);
	await runOrThrow(["avifenc", "-s", "8", "-q", "80", files.jpeg, files.avif]);
	const appleHeic = await buildSwift(appleHeicSource);
	await runOrThrow([appleHeic, files.ultraHdr, files.appleHeic]);
	for (const file of [
		files.jpeg,
		files.heic,
		files.webp,
		files.avif,
		files.tiff,
	])
		await tag(file, [...PERSONAL_TAGS, ...CAPTURE_TAGS]);
	for (const file of [files.ultraHdr, files.appleHeic])
		await tag(file, PERSONAL_TAGS);
	await tag(files.png, PNG_TAGS);
	for (const file of [files.jpeg, files.gif])
		await tag(file, ["-Comment=Photo by Private Person"]);
	return files;
};
