import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { fixtureDirectory } from "./server";
import { workerDirectory } from "./paths";
import { avifToPng } from "./upload-fidelity";

const run = promisify(execFile);
const folder = workerDirectory("carousel-colors");

export const COLORS = {
	red: "rgb(210,40,40)",
	green: "rgb(40,190,60)",
	blue: "rgb(40,60,210)",
	yellow: "rgb(220,200,30)",
	magenta: "rgb(200,40,200)",
} as const;

export type Color = keyof typeof COLORS;

export const colorPng = async (color: Color, width: number, height: number) => {
	await mkdir(folder, { recursive: true });
	const file = path.join(folder, `${color}-${width}x${height}.png`);
	const noise = width > 1000 ? ["-attenuate", "0.25", "+noise", "Uniform"] : [];
	await run("magick", [
		"-size",
		`${width}x${height}`,
		`xc:${COLORS[color]}`,
		...noise,
		file,
	]);
	return file;
};

const meanOf = async (file: string) => {
	await mkdir(folder, { recursive: true });
	const png = await avifToPng(
		file,
		path.join(folder, `${path.basename(file)}.png`),
	);
	const { stdout } = await run("magick", [
		png,
		"-resize",
		"1x1!",
		"-format",
		"%[fx:int(255*r)],%[fx:int(255*g)],%[fx:int(255*b)]",
		"info:",
	]);
	return stdout.trim().split(",").map(Number);
};

const nearest = ([r, g, b]: number[]) =>
	Object.entries(COLORS)
		.map(([name, value]) => {
			const [cr, cg, cb] = value.match(/\d+/g)!.map(Number);
			return { name, distance: (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2 };
		})
		.sort((a, b) => a.distance - b.distance)[0];

export const carouselColors = async (source: string) => {
	const imports = new Map(
		[...source.matchAll(/^import (\w+) from "\.\/([^"]+)";$/gm)].map(
			(match) => [match[1], match[2]],
		),
	);
	const block = source.slice(
		source.indexOf("<Carousel>"),
		source.indexOf("</Carousel>"),
	);
	const sources = [...block.matchAll(/src=\{(\w+)\}/g)].map(
		(match) => match[1],
	);
	return Promise.all(
		sources.map(async (identifier) => {
			const file = imports.get(identifier);
			if (!file || !file.endsWith(".avif") || identifier === "banner")
				return identifier;
			const hit = nearest(await meanOf(path.join(fixtureDirectory, file)));
			return hit.distance < 60 ** 2 ? hit.name : `unknown:${identifier}`;
		}),
	);
};
