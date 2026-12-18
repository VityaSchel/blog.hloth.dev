import { cellMedia } from "../nodeviews/gallery-cells";
import {
	fileFromUrl,
	formatOf,
	originalSize,
	type MediaFacts,
} from "./media-meta";

export type RenderedMedia = MediaFacts & {
	file: string | null;
	url: string | null;
	thumbnail: string | null;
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
