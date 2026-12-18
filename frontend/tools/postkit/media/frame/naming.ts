import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";

const POSTER = /^([\w-]+?)-poster(?:-(\d+)ms)?\.avif$/;

export const posterName = (stem: string, milliseconds: number) =>
	`${stem}-poster-${milliseconds}ms.avif`;

export const posterMilliseconds = (stem: string, file: string) => {
	const match = POSTER.exec(path.basename(file));
	return match && match[1] === stem ? Number(match[2] ?? 0) : null;
};

const IMAGE = /\.(avif|heic|heif|jpe?g|png|webp|gif|tiff?|dng)$/i;

export const storedUpload = async (
	root: string,
	post: string,
	stem: string,
): Promise<string | null> => {
	const directory = path.join(root, post);
	if (!existsSync(directory)) return null;
	const [first] = (await readdir(directory))
		.filter((name) => name.startsWith(`${stem}-`) && !IMAGE.test(name))
		.sort(
			(a, b) =>
				Number(b.startsWith(`${stem}-upload.`)) -
					Number(a.startsWith(`${stem}-upload.`)) || a.localeCompare(b),
		);
	return first ? path.join(directory, first) : null;
};
