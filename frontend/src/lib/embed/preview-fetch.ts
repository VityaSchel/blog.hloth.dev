import { rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { EmbedPreviewKey } from "./services";
import {
	linkKey,
	spotifyKey,
	youtubeKey,
	type LinkPreview,
	type SpotifyPreview,
	type YouTubePreview,
} from "./preview-keys";
import { meta, pageTitle } from "./preview-html";
import { readLimited, readStart } from "./preview-body";

export const MAX_JSON_BYTES = 1_000_000;
export const MAX_PAGE_BYTES = 5_000_000;
export const MAX_IMAGE_BYTES = 5_000_000;
export const REQUEST_TIMEOUT_MS = 20_000;
const USER_AGENT = "Mozilla/5.0 (compatible; blog-previews/1.0)";
const IMAGE_TYPES: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/gif": "gif",
	"image/avif": "avif",
};
const YOUTUBE_SIZES = [
	"maxresdefault",
	"hq720",
	"sddefault",
	"hqdefault",
	"mqdefault",
	"default",
];

export type PreviewFetch = (
	url: string,
	init: RequestInit,
) => Promise<Response>;
export type PreviewJob = { name: string; run: () => Promise<void> };

export const embedEntryName = (key: EmbedPreviewKey) =>
	`${key.kind === "youtube" ? youtubeKey(key.id) : spotifyKey(key.id)}.json`;

export const linkEntryName = (url: string) => `${linkKey(url)}.json`;

export const previewFetcher = (out: string, fetcher: PreviewFetch = fetch) => {
	const writeAtomic = async (name: string, data: string | Uint8Array) => {
		const file = path.join(out, name);
		if (path.dirname(file) !== path.resolve(out))
			throw new Error(`${name} is not a preview file`);
		await writeFile(`${file}.tmp`, data);
		await rename(`${file}.tmp`, file);
	};

	const writeEntry = (key: string, entry: object) =>
		writeAtomic(`${key}.json`, `${JSON.stringify(entry, null, "\t")}\n`);

	const get = async (url: string, accept: string) => {
		const response = await fetcher(url, {
			headers: { "User-Agent": USER_AGENT, Accept: accept },
			redirect: "follow",
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		if (!response.ok) throw new Error(`${url} answered ${response.status}`);
		return { response, url: response.url || url };
	};

	const json = async <Shape>(url: string) => {
		const { response, url: final } = await get(url, "application/json");
		const body = await readLimited(response, final, MAX_JSON_BYTES);
		return JSON.parse(new TextDecoder().decode(body)) as Shape;
	};

	const saveImage = async (url: string, key: string) => {
		const { response, url: final } = await get(url, "image/*");
		const type = (response.headers.get("content-type") ?? "").split(";")[0]!;
		const extension = IMAGE_TYPES[type.trim()];
		if (!extension)
			throw new Error(`${url} is not a JPEG, PNG, WebP, GIF or AVIF image`);
		const name = `${key}.${extension}`;
		await writeAtomic(
			name,
			await readLimited(response, final, MAX_IMAGE_BYTES),
		);
		return name;
	};

	const page = async (url: string) => {
		const { response, url: final } = await get(url, "text/html");
		if (!(response.headers.get("content-type") ?? "").includes("text/html"))
			throw new Error(`${url} is not an HTML page`);
		const body = await readStart(response, MAX_PAGE_BYTES);
		return { url: final, html: new TextDecoder().decode(body) };
	};

	const youtube = async (videoId: string, url: string) => {
		const key = youtubeKey(videoId);
		const watch = `https://www.youtube.com/watch?v=${videoId}`;
		const oembed = await json<{ title?: string; thumbnail_url?: string }>(
			`https://www.youtube.com/oembed?url=${encodeURIComponent(watch)}&format=json`,
		);
		if (!oembed.title) throw new Error(`YouTube has no title for ${videoId}`);
		const candidates = YOUTUBE_SIZES.map(
			(size) => `https://i.ytimg.com/vi/${videoId}/${size}.jpg`,
		);
		if (oembed.thumbnail_url) candidates.push(oembed.thumbnail_url);
		let image: string | undefined;
		for (const candidate of candidates) {
			image = await saveImage(candidate, key).catch(() => undefined);
			if (image) break;
		}
		if (!image) throw new Error(`no thumbnail of ${videoId} could be fetched`);
		const entry: YouTubePreview = {
			kind: "youtube",
			url,
			title: oembed.title,
			image,
			fetched: new Date().toISOString(),
		};
		await writeEntry(key, entry);
	};

	const spotify = async (id: string, url: string, link: string) => {
		const key = spotifyKey(id);
		const oembed = await json<{ title?: string; thumbnail_url?: string }>(
			`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`,
		);
		if (!oembed.title || !oembed.thumbnail_url)
			throw new Error(`Spotify has no title or cover for ${link}`);
		const image = await saveImage(oembed.thumbnail_url, key);
		const subtitle = await page(link)
			.then(({ html }) => meta(html, "name", "music:musician_description"))
			.catch(() => undefined);
		const entry: SpotifyPreview = {
			kind: "spotify",
			url,
			title: oembed.title,
			...(subtitle ? { subtitle } : {}),
			image,
			fetched: new Date().toISOString(),
		};
		await writeEntry(key, entry);
	};

	const richLink = async (url: string) => {
		const key = linkKey(url);
		const { url: finalUrl, html } = await page(url);
		const ogImage = meta(html, "property", "og:image");
		const image = ogImage
			? await saveImage(new URL(ogImage, finalUrl).href, key).catch(
					() => undefined,
				)
			: undefined;
		const entry: LinkPreview = {
			kind: "link",
			url,
			title: pageTitle(html) || new URL(url).hostname,
			siteName: meta(html, "property", "og:site_name") || new URL(url).hostname,
			description: meta(html, "name", "description"),
			...(image ? { image } : {}),
			fetched: new Date().toISOString(),
		};
		await writeEntry(key, entry);
	};

	return {
		embed: (key: EmbedPreviewKey, url: string, link: string): PreviewJob => ({
			name: embedEntryName(key),
			run: () =>
				key.kind === "youtube"
					? youtube(key.id, url)
					: spotify(key.id, url, link),
		}),
		link: (url: string): PreviewJob => ({
			name: linkEntryName(url),
			run: () => richLink(url),
		}),
	};
};
