import { readFile } from "node:fs/promises";
import path from "node:path";
import { assetModuleId } from "blog.hloth.dev-editor/src/host/asset-trash";
import { attributesTarget } from "blog.hloth.dev-editor/src/previews/targets";
import type { RenderItem } from "blog.hloth.dev-editor/src/api";
import { PREVIEWS, previewEntryName } from "./preview-jobs";

const IMAGE = /^[\w-]+\.(jpg|jpeg|png|webp|gif|avif)$/;

const readEntry = (name: string) =>
	readFile(path.join(PREVIEWS, name), "utf8").then(
		(text) => JSON.parse(text) as { image?: unknown },
		() => null,
	);

const loadImage = (name: string) =>
	import(/* @vite-ignore */ assetModuleId(path.join(PREVIEWS, name))).then(
		(module: { default: unknown }) => module.default,
		() => undefined,
	);

export const freshPreviews = async (item: RenderItem) => {
	const files = new Map<string, unknown>();
	const target = attributesTarget(item.name, item.attributes);
	const name = target && previewEntryName(target);
	const entry = name ? await readEntry(name) : null;
	if (!name || !entry) return files;
	files.set(name, entry);
	if (typeof entry.image !== "string" || !IMAGE.test(entry.image)) return files;
	const image = await loadImage(entry.image);
	if (image) files.set(entry.image, image);
	return files;
};
