const TYPES: Record<string, string> = {
	avif: "image/avif",
	dng: "image/x-adobe-dng",
	gif: "image/gif",
	heic: "image/heic",
	heif: "image/heif",
	jpeg: "image/jpeg",
	jpg: "image/jpeg",
	png: "image/png",
	tif: "image/tiff",
	tiff: "image/tiff",
	webp: "image/webp",
};

export const originalExtension = (url: string) =>
	/\.([a-z0-9]+)$/i.exec(url.split(/[?#]/)[0])?.[1]?.toLowerCase() ?? "";

const NOT_SHOWN = new Set(["dng"]);

export const originalLink = (url: string) => {
	const extension = originalExtension(url);
	const type = TYPES[extension];
	return {
		href: url,
		...(type ? { type } : {}),
		...(NOT_SHOWN.has(extension) ? { download: "" } : {}),
	};
};
