import path from "node:path";
import type { VerifyRules } from "../verify";

export const ORIGINAL_RULES: VerifyRules = {
	anyProfile: true,
	xmpByTag: true,
	embedded: true,
};

export const ORIGINAL_QUERY = "?url&no-inline";

const FORMATS: Record<string, { name: string; shown: boolean }> = {
	avif: { name: "AVIF", shown: true },
	dng: { name: "DNG", shown: false },
	gif: { name: "GIF", shown: true },
	heic: { name: "HEIC", shown: false },
	heif: { name: "HEIF", shown: false },
	jpeg: { name: "JPEG", shown: true },
	jpg: { name: "JPEG", shown: true },
	png: { name: "PNG", shown: true },
	tif: { name: "TIFF", shown: false },
	tiff: { name: "TIFF", shown: false },
	webp: { name: "WebP", shown: true },
};

export const extensionOf = (file: string) =>
	path.extname(file).slice(1).toLowerCase();

export const formatOf = (file: string) => FORMATS[extensionOf(file)];

export const isOriginalFormat = (file: string) => formatOf(file) !== undefined;

export const originalName = (stem: string, source: string) =>
	`${stem}-original.${extensionOf(source)}`;

export const ORIGINAL_NAME = /^([\w-]+)-original\.([a-z0-9]+)$/;

export const stemOf = (specifier: string) => {
	const name = path.basename(specifier.split("?")[0]);
	return /^([\w-]+)\.[a-z0-9]+$/i.exec(name)?.[1] ?? null;
};
