import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { runOrThrow } from "../toolchain";
import { fileURLToPath } from "node:url";

export type TaggedInputs = {
	jpeg: string;
	png: string;
	heic: string;
	sdrAvif: string;
	gainMapAvif: string;
};

export const PRIVATE_TAGS = [
	"-Make=Postkit Test Camera",
	"-Model=PK-1",
	"-DateTimeOriginal=2024:05:06 07:08:09",
	"-XMP-dc:Creator=Private Person",
	"-XMP-dc:Title=private title",
];

const tag = (file: string) =>
	runOrThrow(["exiftool", "-q", "-overwrite_original", ...PRIVATE_TAGS, file]);

export const REAL_GAIN_MAP_AVIF = fileURLToPath(
	new URL(
		"../../e2e/fixtures/real-post/a47d9fb733594a52-680w.avif",
		import.meta.url,
	),
);

export const buildTaggedInputs = async (
	directory: string,
	gainMapSource = REAL_GAIN_MAP_AVIF,
): Promise<TaggedInputs> => {
	await mkdir(directory, { recursive: true });
	const at = (name: string) => path.join(directory, name);
	const inputs: TaggedInputs = {
		jpeg: at("camera-photo.jpg"),
		png: at("screenshot.png"),
		heic: at("phone-photo.heic"),
		sdrAvif: at("already-converted.avif"),
		gainMapAvif: at("already-converted-hdr.avif"),
	};
	await runOrThrow(
		["magick", "-size", "64x48", "gradient:#2563eb-#f59e0b"].concat([
			"-quality",
			"90",
			inputs.jpeg,
		]),
	);
	await runOrThrow(["magick", inputs.jpeg, inputs.png]);
	await tag(inputs.jpeg);
	await tag(inputs.png);
	await runOrThrow(
		["sips", "-s", "format", "heic", inputs.jpeg].concat([
			"--out",
			inputs.heic,
		]),
	);
	await tag(inputs.heic);
	await runOrThrow([
		"avifenc",
		"-s",
		"8",
		"-q",
		"80",
		inputs.jpeg,
		inputs.sdrAvif,
	]);
	await tag(inputs.sdrAvif);
	await copyFile(gainMapSource, inputs.gainMapAvif);
	await tag(inputs.gainMapAvif);
	return inputs;
};
