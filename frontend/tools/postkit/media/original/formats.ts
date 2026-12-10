import path from "node:path";

export const ORIGINAL_QUERY = "?url&no-inline";

const FORMATS: Record<string, { name: string; shown: boolean }> = {
	avif: { name: "AVIF", shown: true },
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

export const stemOf = (specifier: string) => {
	const name = path.basename(specifier.split("?")[0]);
	return /^([\w-]+)\.[a-z0-9]+$/i.exec(name)?.[1] ?? null;
};
