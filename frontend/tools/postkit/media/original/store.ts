import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { run } from "../toolchain";
import { formatOf, isOriginalFormat } from "./formats";

export type OriginalFacts = {
	name: string;
	format: string;
	bytes: number;
	width: number | null;
	height: number | null;
	downloads: boolean;
};

export const storedOriginal = async (
	root: string,
	post: string,
	stem: string,
): Promise<string | null> => {
	const directory = path.join(root, post);
	if (!existsSync(directory)) return null;
	const candidates = (await readdir(directory))
		.filter((name) => name.startsWith(`${stem}-`) && isOriginalFormat(name))
		.sort(
			(a, b) =>
				Number(b.startsWith(`${stem}-upload.`)) -
					Number(a.startsWith(`${stem}-upload.`)) || a.localeCompare(b),
		);
	return candidates[0] ? path.join(directory, candidates[0]) : null;
};

const dimensions = async (file: string) => {
	const { stdout, code } = await run([
		"exiftool",
		"-j",
		"-n",
		"-ImageWidth",
		"-ImageHeight",
		"-Orientation",
		"-Rotation",
		file,
	]);
	if (code !== 0) return { width: null, height: null };
	const { ImageWidth, ImageHeight, Orientation, Rotation } = (JSON.parse(
		stdout,
	)[0] ?? {}) as Record<string, number | undefined>;
	if (!ImageWidth || !ImageHeight) return { width: null, height: null };
	const turned = /\.(heic|heif|avif)$/i.test(file)
		? (Rotation ?? 0) % 2 === 1
		: (Orientation ?? 1) >= 5;
	return turned
		? { width: ImageHeight, height: ImageWidth }
		: { width: ImageWidth, height: ImageHeight };
};

export const originalFacts = async (file: string): Promise<OriginalFacts> => {
	const format = formatOf(file);
	return {
		name: path.basename(file),
		format: format?.name ?? path.extname(file).slice(1).toUpperCase(),
		bytes: (await stat(file)).size,
		...(await dimensions(file)),
		downloads: !(format?.shown ?? false),
	};
};
