import type { Page } from "@playwright/test";
import { copyFile, mkdir, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { contentDirectory, writeAtomic } from "./paths";
import { renderableSource } from "./visual-source";
import { syncContent } from "./content-sync";
import { ignoreContentReloads } from "./hmr";

const INDEX = "index.mdx";
const MIRROR_SUFFIX = "-page";

const sizeOf = (file: string) =>
	stat(file).then(
		(info) => info.size,
		() => -1,
	);

const mirrorMedia = async (from: string, to: string) => {
	for (const entry of await readdir(from, { withFileTypes: true })) {
		if (!entry.isFile() || entry.name.startsWith(".") || entry.name === INDEX)
			continue;
		const source = path.join(from, entry.name);
		const target = path.join(to, entry.name);
		if ((await sizeOf(source)) !== (await sizeOf(target)))
			await copyFile(source, target);
	}
};

const writeIfChanged = async (file: string, text: string) => {
	if ((await readFile(file, "utf8").catch(() => null)) === text) return false;
	await writeAtomic(file, text);
	return true;
};

const mirrorSlug = (slug: string) => `${slug}${MIRROR_SUFFIX}`;

const MIRROR_PATH = new RegExp(
	`(drafts(?:/|%2F)[\\w-]+?)${MIRROR_SUFFIX}(?=/|%2F)`,
	"g",
);

const WORKER_PATH = /(drafts(?:\/|%2F))w\d+-/g;

export const unmirror = (value: string | undefined) =>
	value?.replace(MIRROR_PATH, "$1");

export const unscope = (value: string | undefined) =>
	value?.replace(WORKER_PATH, "$1");

export const writePageMirror = async (slug: string, saved: string) => {
	const mirror = contentDirectory(mirrorSlug(slug));
	await mkdir(mirror, { recursive: true });
	await mirrorMedia(contentDirectory(slug), mirror);
	return writeIfChanged(
		path.join(mirror, INDEX),
		renderableSource(saved).source,
	);
};

const pageSlug = async (slug: string) => {
	const saved = await readFile(
		path.join(contentDirectory(slug), INDEX),
		"utf8",
	).catch(() => null);
	if (saved === null) return slug;
	if (renderableSource(saved).dropped.length === 0) {
		await syncContent(slug);
		return slug;
	}
	await writePageMirror(slug, saved);
	await syncContent(mirrorSlug(slug));
	return mirrorSlug(slug);
};

export const gotoPage = async (
	page: Page,
	slug: string,
	options: Parameters<Page["goto"]>[1] = {},
) => {
	const shown = await pageSlug(slug);
	await ignoreContentReloads(page);
	for (let attempt = 0; ; attempt += 1) {
		const response = await page.goto(`/${shown}`, options);
		if (response?.status() !== 404 || attempt >= 2) return response;
		await syncContent(shown);
	}
};
