import { describe, expect, test } from "bun:test";
import {
	factLine,
	fileFromUrl,
	formatBytes,
	formatDuration,
	formatOf,
	metaLine,
	originalSize,
	routeNote,
} from "../src/media/media-meta";

const MB = 1024 * 1024;
const SOURCE = 18.2 * MB;
const STORED = 1.1 * MB;
const FS =
	"/@fs/private/tmp/drafts/w0-markdown/f0a77f269fae089b.avif?origWidth=1600&origHeight=1000&origFormat=avif";
const IMAGE = `/_image?href=${encodeURIComponent(FS)}&w=680&h=425&f=avif`;

describe("media meta line (D5)", () => {
	test("source and stored sizes known: the full route note", () => {
		expect(
			metaLine({
				width: 1600,
				height: 1000,
				format: "AVIF",
				sourceBytes: SOURCE,
				storedBytes: STORED,
			}),
		).toBe("Re-encoded · 18.2 MB → 1.1 MB · 1600 × 1000");
	});

	test("the fact line leaves the route note to its own span", () => {
		const facts = {
			width: 1600,
			height: 1000,
			format: "AVIF",
			sourceBytes: SOURCE,
			storedBytes: STORED,
		};
		expect(factLine(facts)).toBe("1600 × 1000");
		expect(routeNote(facts)).toBe("Re-encoded · 18.2 MB → 1.1 MB");
		expect(factLine({ ...facts, sourceBytes: undefined })).toBe(
			"1600 × 1000 · 1.1 MB · AVIF",
		);
	});

	test("stored size unknown: re-encoded as AVIF from the source size", () => {
		expect(metaLine({ format: "AVIF", sourceBytes: SOURCE })).toBe(
			"Re-encoded as AVIF · from 18.2 MB",
		);
		expect(routeNote({ sourceBytes: SOURCE, storedBytes: 0 })).toBe(
			"Re-encoded as AVIF · from 18.2 MB",
		);
	});

	test("a file from an earlier session ends with its size and format", () => {
		expect(
			metaLine({
				width: 1600,
				height: 1000,
				format: "AVIF",
				storedBytes: 412 * 1024,
			}),
		).toBe("1600 × 1000 · 412 KB · AVIF");
		expect(metaLine({ format: "AVIF" })).toBe("AVIF");
		expect(routeNote({ storedBytes: STORED })).toBeNull();
	});

	test("videos show their duration", () => {
		expect(
			metaLine({ width: 1920, height: 1080, duration: 14.2, format: "WebM" }),
		).toBe("1920 × 1080 · 0:14 · WebM");
	});

	test("nothing known gives an empty line", () => {
		expect(metaLine({})).toBe("");
		expect(metaLine({ duration: Number.NaN })).toBe("");
	});
});

describe("media meta formatting", () => {
	test("bytes use KB under a megabyte and one decimal above", () => {
		expect(formatBytes(100)).toBe("1 KB");
		expect(formatBytes(412 * 1024)).toBe("412 KB");
		expect(formatBytes(SOURCE)).toBe("18.2 MB");
	});

	test("durations read m:ss", () => {
		expect(formatDuration(14.2)).toBe("0:14");
		expect(formatDuration(75)).toBe("1:15");
	});

	test("formats come from the extension", () => {
		expect(formatOf("a.avif")).toBe("AVIF");
		expect(formatOf("clip.WEBM")).toBe("WebM");
		expect(formatOf("notes.txt")).toBeUndefined();
		expect(formatOf(null)).toBeUndefined();
	});
});

describe("rendered element URLs", () => {
	test("the file name is read from the original, not the resized variant", () => {
		expect(fileFromUrl(FS)).toBe("f0a77f269fae089b.avif");
		expect(fileFromUrl(IMAGE)).toBe("f0a77f269fae089b.avif");
		expect(fileFromUrl("/src/content/drafts/x/My%20photo.avif")).toBe(
			"My photo.avif",
		);
		expect(fileFromUrl(null)).toBeNull();
	});

	test("dimensions come from origWidth and origHeight", () => {
		expect(originalSize(FS)).toEqual({ width: 1600, height: 1000 });
		expect(originalSize(IMAGE)).toEqual({ width: 1600, height: 1000 });
		expect(originalSize("/plain.avif")).toEqual({});
	});
});

describe("renderedMedia", () => {
	test("reads the file, size and thumbnail from a rendered Image", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/media-meta");
		const figure = document.createElement("figure");
		figure.innerHTML = `<a class="img-container" data-href="${FS}"><picture><img src="/thumb.avif" alt=""></picture></a>`;
		expect(renderedMedia(figure)).toMatchObject({
			file: "f0a77f269fae089b.avif",
			width: 1600,
			height: 1000,
			format: "AVIF",
			url: FS,
		});
		expect(renderedMedia(figure).thumbnail).toContain("/thumb.avif");
		expect(renderedMedia(null)).toMatchObject({ file: null, url: null });
	});

	test("an image field on a rendered video shows the poster file", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/media-meta");
		const poster =
			"/@fs/tmp/post/b661752a21a53afe-poster.avif?origWidth=640&origHeight=360&origFormat=avif";
		const figure = document.createElement("figure");
		figure.innerHTML = `<video poster="${poster}" preload="none"><source src="/tmp/post/b661752a21a53afe.webm"></video>`;
		expect(renderedMedia(figure, "image")).toEqual({
			width: 640,
			height: 360,
			file: "b661752a21a53afe-poster.avif",
			url: poster,
			format: "AVIF",
			thumbnail: poster,
		});
		expect(renderedMedia(figure).file).toBe("b661752a21a53afe.webm");
		expect(renderedMedia(figure).thumbnail).toBe(poster);
		figure.innerHTML = "<video><source src='/a.webm'></video>";
		expect(renderedMedia(figure, "image")).toMatchObject({
			file: null,
			url: null,
			thumbnail: null,
		});
	});

	const VIDEO = `<video poster="/poster.avif" preload="none"><source src="/post/clip-hvc1.mp4" type="video/mp4; codecs=hvc1"><source src="/post/clip.webm"></video>`;
	const EMOJI = `<span class="postkit-inline" data-component="Emoji"><img src="/smile.webp"></span>`;
	const INLINE_IMAGE = `<span class="postkit-inline postkit-inline-image"><img src="/tiny.avif" data-href="/post/tiny.avif"></span>`;

	test("pictures in a video's caption are not its thumbnail or file", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/media-meta");
		for (const caption of [EMOJI, INLINE_IMAGE]) {
			const figure = document.createElement("figure");
			figure.innerHTML = `${VIDEO}<figcaption>Cooking ${caption}</figcaption>`;
			const media = renderedMedia(figure);
			expect(media.thumbnail).toBe("/poster.avif");
			expect(media.file).toStartWith("clip");
		}
	});

	test("a caption's picture never stands in for a missing one", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/media-meta");
		const figure = document.createElement("figure");
		figure.innerHTML = `<figcaption>${INLINE_IMAGE}</figcaption>`;
		expect(renderedMedia(figure)).toMatchObject({
			file: null,
			thumbnail: null,
		});
	});

	test("each video field shows its own file", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/media-meta");
		const figure = document.createElement("figure");
		figure.innerHTML = VIDEO;
		expect(renderedMedia(figure, "video", "src").file).toBe("clip.webm");
		expect(renderedMedia(figure, "video", "srcHvc1")).toMatchObject({
			file: "clip-hvc1.mp4",
			format: "MP4",
			thumbnail: "/poster.avif",
		});
		figure.querySelector("source[type]")?.remove();
		expect(renderedMedia(figure, "video", "srcHvc1").file).toBeNull();
	});
});
