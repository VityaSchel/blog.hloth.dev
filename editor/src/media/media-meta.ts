import { cellMedia } from "../nodeviews/gallery-cells";
import { uploadedName, uploadedSize, uploadedThumbnail } from "./client";

export type MediaFacts = {
	width?: number;
	height?: number;
	duration?: number;
	format?: string;
	storedBytes?: number;
	sourceBytes?: number;
};

export type RenderedMedia = MediaFacts & {
	file: string | null;
	url: string | null;
	thumbnail: string | null;
};

const KB = 1024;
const MB = KB * KB;

export const formatBytes = (bytes: number) =>
	bytes < MB
		? `${Math.max(1, Math.round(bytes / KB))} KB`
		: `${(bytes / MB).toFixed(1)} MB`;

export const formatDuration = (seconds: number) => {
	const whole = Math.max(0, Math.round(seconds));
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const FORMATS: Record<string, string> = {
	avif: "AVIF",
	webm: "WebM",
	mp4: "MP4",
	jpg: "JPEG",
	jpeg: "JPEG",
	png: "PNG",
	webp: "WebP",
	gif: "GIF",
};

export const formatOf = (file: string | null | undefined) => {
	const extension = file?.split(".").pop()?.toLowerCase() ?? "";
	return FORMATS[extension];
};

const sized = (bytes: number | undefined): bytes is number =>
	typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0;

export const routeNote = ({ format, storedBytes, sourceBytes }: MediaFacts) => {
	if (!sized(sourceBytes)) return null;
	return sized(storedBytes)
		? `Re-encoded · ${formatBytes(sourceBytes)} → ${formatBytes(storedBytes)}`
		: `Re-encoded as ${format ?? "AVIF"} · from ${formatBytes(sourceBytes)}`;
};

export const factLine = (facts: MediaFacts) => {
	const parts: string[] = [];
	if (facts.width && facts.height)
		parts.push(`${facts.width} × ${facts.height}`);
	if (sized(facts.duration)) parts.push(formatDuration(facts.duration));
	if (!routeNote(facts)) {
		if (sized(facts.storedBytes)) parts.push(formatBytes(facts.storedBytes));
		if (facts.format) parts.push(facts.format);
	}
	return parts.join(" · ");
};

export const metaLine = (facts: MediaFacts) =>
	[routeNote(facts), factLine(facts)].filter(Boolean).join(" · ");

const originalHref = (url: string) => {
	const parsed = new URL(url, "http://local");
	return parsed.pathname === "/_image"
		? (parsed.searchParams.get("href") ?? url)
		: url;
};

export const fileFromUrl = (url: string | null | undefined) => {
	if (!url) return null;
	const path = new URL(originalHref(url), "http://local").pathname;
	const name = decodeURIComponent(path.split("/").pop() ?? "");
	return name || null;
};

export const originalSize = (url: string | null | undefined) => {
	if (!url) return {};
	const params = new URL(originalHref(url), "http://local").searchParams;
	const width = Number(params.get("origWidth"));
	const height = Number(params.get("origHeight"));
	return width > 0 && height > 0 ? { width, height } : {};
};

const CAPTION = "figcaption, .postkit-inline";

const outsideCaption = <T extends Element>(
	element: Element,
	selector: string,
) =>
	Array.from(element.querySelectorAll<T>(selector)).find((found) => {
		const caption = found.closest(CAPTION);
		return !caption || caption.contains(element);
	});

const VIDEO_SOURCES: Record<string, string> = {
	src: "source:not([type])",
	srcHvc1: 'source[type*="hvc1"]',
};

const videoUrl = (video: HTMLVideoElement, prop?: string) => {
	if (prop && prop in VIDEO_SOURCES)
		return video.querySelector(VIDEO_SOURCES[prop])?.getAttribute("src");
	return video.currentSrc || video.querySelector("source")?.getAttribute("src");
};

const mediaUrl = (element: Element, prop?: string) => {
	const anchor = outsideCaption<HTMLElement>(element, "[data-href]");
	if (anchor?.dataset.href) return anchor.dataset.href;
	const video = element.querySelector("video");
	return (video && videoUrl(video, prop)) || null;
};

const thumbnailOf = (element: Element) => {
	const image = outsideCaption<HTMLImageElement>(element, "img");
	if (image) return image.currentSrc || image.src || null;
	return element.querySelector("video")?.getAttribute("poster") ?? null;
};

const posterOf = (video: HTMLVideoElement): RenderedMedia => {
	const url = video.getAttribute("poster");
	const file = fileFromUrl(url);
	return {
		...originalSize(url),
		file,
		url,
		format: formatOf(file),
		thumbnail: url,
	};
};

export const renderedMedia = (
	host: Element | null,
	accept?: "image" | "video",
	prop?: string,
): RenderedMedia => {
	const element = cellMedia(host) ?? host;
	const shown = element?.querySelector("video");
	if (accept === "image" && shown) return posterOf(shown);
	const url = element ? mediaUrl(element, prop) : null;
	const file = fileFromUrl(url);
	const size = shown?.videoWidth
		? { width: shown.videoWidth, height: shown.videoHeight }
		: originalSize(url);
	return {
		...size,
		duration: shown?.duration,
		file,
		url,
		format: formatOf(file),
		thumbnail: element ? thumbnailOf(element) : null,
	};
};

export const watchMedia = (host: Element | null, onchange: () => void) => {
	if (!host) return;
	const observer = new MutationObserver(onchange);
	observer.observe(host.closest('[data-component="Gallery"]') ?? host, {
		childList: true,
		subtree: true,
	});
	return () => observer.disconnect();
};

export const timedSize = (url: string) => {
	const absolute = new URL(url, location.href).href;
	const entry = performance
		.getEntriesByName(absolute)
		.find(
			(candidate): candidate is PerformanceResourceTiming =>
				"encodedBodySize" in candidate,
		);
	return entry?.encodedBodySize || undefined;
};

export const storedSize = async (url: string | null) => {
	if (!url) return undefined;
	const timed = timedSize(url);
	if (timed) return timed;
	try {
		const response = await fetch(url, { method: "HEAD" });
		const length = Number(response.headers.get("content-length"));
		return response.ok && length > 0 ? length : undefined;
	} catch {
		return undefined;
	}
};

export const sessionFacts = (identifier: string | undefined) => ({
	name: identifier ? uploadedName(identifier) : null,
	sourceBytes: (identifier && uploadedSize(identifier)) || undefined,
	thumbnail: identifier ? uploadedThumbnail(identifier) : null,
});
