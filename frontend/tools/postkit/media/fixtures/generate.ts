import { mkdir, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildSwift } from "../hdr/build";
import { runOrThrow } from "../toolchain";
import { renderIntents } from "./intents";
import { withMpf } from "./mpf";

export type Fixtures = {
	ultraHdr: string;
	rotated: string;
	appleHeic: string;
	mpfJpeg: string;
	sdrPng: string;
};

const samplesDirectory =
	process.env.POSTKIT_SAMPLES ??
	path.join(homedir(), "Library/Application Support/postkit/samples");

const ONLINE_SAMPLES = [
	"apple_gainmap_new.jpg",
	"paris_exif_xmp_icc_gainmap_bigendian.jpg",
].map(
	(name) =>
		`https://raw.githubusercontent.com/AOMediaCodec/libavif/main/tests/data/${name}`,
);

const appleHeicSource = fileURLToPath(
	new URL("./apple-heic.swift", import.meta.url),
);

const rawOptions = (width: number, height: number) => ({
	raw: { width, height, channels: 4 as const },
});

const ultraHdr = async (directory: string, width: number, height: number) => {
	const intents = renderIntents(width, height);
	const sdr = path.join(directory, "sdr.rgba8888");
	const hdr = path.join(directory, "hdr.rgba1010102");
	const output = path.join(directory, "ultrahdr.jpg");
	await Bun.write(sdr, intents.sdr);
	await Bun.write(hdr, intents.hdr);
	await runOrThrow(
		["ultrahdr_app", "-m", "0", "-p", hdr, "-y", sdr, "-a", "5", "-b", "3"]
			.concat(["-w", String(width), "-h", String(height)])
			.concat(["-t", "1", "-C", "1", "-c", "1", "-R", "1", "-z", output]),
	);
	return { output, sdr: intents.sdr };
};

const mpfJpeg = async (sdr: Uint8Array, width: number, height: number) => {
	const primary = await sharp(sdr, rawOptions(width, height))
		.jpeg({ quality: 85 })
		.toBuffer();
	const secondary = await sharp(sdr, rawOptions(width, height))
		.resize(160)
		.jpeg({ quality: 70 })
		.toBuffer();
	return withMpf(new Uint8Array(primary), new Uint8Array(secondary));
};

export const generateFixtures = async (
	directory: string,
	width = 1600,
	height = 1200,
): Promise<Fixtures> => {
	await mkdir(directory, { recursive: true });
	const fixture = (name: string) => path.join(directory, name);
	const { output, sdr } = await ultraHdr(directory, width, height);
	await runOrThrow(
		[
			"exiftool",
			"-q",
			"-n",
			"-Orientation=6",
			"-o",
			fixture("rotated.jpg"),
		].concat([output]),
	);
	const appleHeic = await buildSwift(appleHeicSource);
	await runOrThrow([appleHeic, output, fixture("apple.heic")]);
	await Bun.write(fixture("mpf.jpg"), await mpfJpeg(sdr, width, height));
	await sharp(sdr, rawOptions(width, height)).png().toFile(fixture("sdr.png"));
	return {
		ultraHdr: output,
		rotated: fixture("rotated.jpg"),
		appleHeic: fixture("apple.heic"),
		mpfJpeg: fixture("mpf.jpg"),
		sdrPng: fixture("sdr.png"),
	};
};

const fetchSamples = async (directory = samplesDirectory) => {
	if (process.env.POSTKIT_ONLINE !== "1") return;
	await mkdir(directory, { recursive: true });
	for (const url of ONLINE_SAMPLES) {
		const target = path.join(directory, path.basename(url));
		if (await Bun.file(target).exists()) continue;
		const response = await fetch(url);
		if (response.ok) await Bun.write(target, response);
	}
};

const SAMPLE_EXTENSIONS = /\.(jpe?g|heic|heif|avif)$/i;

const sampleFilter = () => {
	const pattern = process.env.POSTKIT_SAMPLES_FILTER;
	return pattern ? new RegExp(pattern) : null;
};

export const sampleFiles = async () => {
	const entries = await readdir(samplesDirectory).catch(() => [] as string[]);
	const filter = sampleFilter();
	return entries
		.filter((entry) => SAMPLE_EXTENSIONS.test(entry))
		.filter((entry) => filter?.test(entry) ?? true)
		.sort()
		.map((entry) => path.join(samplesDirectory, entry));
};

if (import.meta.main) {
	const [directory] = Bun.argv.slice(2);
	if (!directory) throw new Error("usage: generate.ts <directory>");
	await fetchSamples();
	console.log(JSON.stringify(await generateFixtures(path.resolve(directory))));
}
