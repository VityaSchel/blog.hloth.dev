import { execFile } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const SRGB = "/System/Library/ColorSync/Profiles/sRGB Profile.icc";
const SIDE = "200";

export const dimensionsOf = async (file: string) => {
	const { stdout } = await run("sips", [
		"-g",
		"pixelWidth",
		"-g",
		"pixelHeight",
		file,
	]);
	const value = (key: string) =>
		Number(new RegExp(`${key}: (\\d+)`).exec(stdout)?.[1]);
	return { width: value("pixelWidth"), height: value("pixelHeight") };
};

export const sizeOf = async (file: string) => (await stat(file)).size;

const ORIENTATIONS = [
	"TopLeft",
	"TopRight",
	"BottomRight",
	"BottomLeft",
	"LeftTop",
	"RightTop",
	"RightBottom",
	"LeftBottom",
];

const orientationOf = async (file: string) => {
	const { stdout } = await run("exiftool", ["-n", "-s3", "-Orientation", file]);
	return ORIENTATIONS[Number(stdout.trim()) - 1] ?? "TopLeft";
};

export const avifToPng = async (file: string, target: string) => {
	await run("avifdec", [file, target]);
	return target;
};

const normalized = async (file: string, folder: string, name: string) => {
	const decoded = path.join(folder, `${name}-full.png`);
	const target = path.join(folder, `${name}.png`);
	const input = file.endsWith(".avif")
		? await avifToPng(file, path.join(folder, `${name}-avif.png`))
		: file;
	await run("sips", [
		"-s",
		"format",
		"png",
		"--matchTo",
		SRGB,
		input,
		"--out",
		decoded,
	]);
	await run("magick", [
		decoded,
		"-orient",
		await orientationOf(file),
		"-auto-orient",
		"-resize",
		`${SIDE}x${SIDE}!`,
		target,
	]);
	return target;
};

const rmse = async (a: string, b: string) => {
	const { stderr } = await run("magick", [
		"compare",
		"-metric",
		"RMSE",
		a,
		b,
		"null:",
	]).catch((error: { stderr?: string }) => ({ stderr: error.stderr ?? "" }));
	return Number(/\(([\d.e-]+)\)/.exec(stderr)?.[1] ?? Number.NaN);
};

export const fidelity = async (source: string, output: string) => {
	const folder = await mkdtemp(path.join(tmpdir(), "postkit-fidelity-"));
	try {
		const [a, b] = await Promise.all([
			normalized(source, folder, "source"),
			normalized(output, folder, "output"),
		]);
		const flipped = path.join(folder, "flipped.png");
		await run("magick", [b, "-flip", "-flop", flipped]);
		return { straight: await rmse(a, b), flipped: await rmse(a, flipped) };
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
};
