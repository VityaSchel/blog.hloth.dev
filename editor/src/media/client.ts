import type { UploadResponse } from "./protocol";

const hdrStops = new Map<string, number | null>();
const uploaded = new Map<
	string,
	{ name: string; size: number; thumbnail: string | null }
>();

const thumbnailOf = (file: File) =>
	file.type.startsWith("image/") && typeof URL.createObjectURL === "function"
		? URL.createObjectURL(file)
		: null;

export const rememberUpload = (result: UploadResponse, file?: File) => {
	if (result.status !== "ok" || !result.identifiers.length) return;
	const [identifier] = result.identifiers;
	hdrStops.set(identifier, result.hdr ? Math.log2(result.hdr.headroom) : null);
	if (file)
		uploaded.set(identifier, {
			name: file.name,
			size: file.size,
			thumbnail: thumbnailOf(file),
		});
};

export const uploadedName = (identifier: string) =>
	uploaded.get(identifier)?.name ?? null;

export const uploadedSize = (identifier: string) =>
	uploaded.get(identifier)?.size ?? null;

export const uploadedThumbnail = (identifier: string) =>
	uploaded.get(identifier)?.thumbnail ?? null;

export const uploadedStops = (identifier: string) => hdrStops.get(identifier);

export const renderedHeadroom = (element: Element | null): number | null => {
	const value = element
		?.querySelector("picture[data-hdr-headroom]")
		?.getAttribute("data-hdr-headroom");
	const headroom = value ? Number(value) : Number.NaN;
	return Number.isFinite(headroom) && headroom > 0 ? headroom : null;
};

export const headroomLabel = (headroom: number) =>
	`HDR · ${headroom.toFixed(1)} stops`;

export const assetComponent = (files: string[]) =>
	files[0]?.endsWith(".webm") ? "Video" : "Image";

const collator = new Intl.Collator("en", { numeric: true });

export const naturalOrder = <T extends { name: string }>(files: Iterable<T>) =>
	Array.from(files).sort((a, b) => collator.compare(a.name, b.name));

export type PickOptions = { accept: string; multiple?: boolean };

const pickOptions = (pick: PickOptions | string, multiple: boolean) =>
	typeof pick === "string" ? { accept: pick, multiple } : pick;

export const pickFiles = (pick: PickOptions | string, multiple = true) =>
	new Promise<File[]>((resolve) => {
		const options = pickOptions(pick, multiple);
		const input = document.createElement("input");
		input.type = "file";
		input.accept = options.accept;
		input.multiple = options.multiple ?? true;
		input.onchange = () => resolve(naturalOrder(input.files ?? []));
		input.oncancel = () => resolve([]);
		input.click();
	});

export const pickFile = async (accept: string) =>
	(await pickFiles({ accept, multiple: false }))[0] ?? null;

export const ACCEPT = {
	image: "image/*,.heic,.heif,.avif",
	video: "video/*,.mov",
	media: "image/*,.heic,.heif,.avif,video/*,.mov",
} as const;
