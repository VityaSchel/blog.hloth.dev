import { describe, expect, test } from "bun:test";

const VIDEO = `<video poster="/poster.avif" preload="none"><source src="/post/clip-hvc1.mp4" type="video/mp4; codecs=hvc1"><source src="/post/clip.webm"></video>`;
const EMOJI = `<span class="postkit-inline" data-component="Emoji"><img src="/smile.webp"></span>`;
const INLINE_IMAGE = `<span class="postkit-inline postkit-inline-image"><img src="/tiny.avif" data-href="/post/tiny.avif"></span>`;

describe("renderedMedia on a captioned video", () => {
	test("pictures in a video's caption are not its thumbnail or file", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/rendered-media");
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
		const { renderedMedia } = await import("../src/media/rendered-media");
		const figure = document.createElement("figure");
		figure.innerHTML = `<figcaption>${INLINE_IMAGE}</figcaption>`;
		expect(renderedMedia(figure)).toMatchObject({
			file: null,
			thumbnail: null,
		});
	});

	test("each video field shows its own file", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/rendered-media");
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

	test("an inline image is its own file, in a caption or not", async () => {
		await import("./dom");
		const { renderedMedia } = await import("../src/media/rendered-media");
		for (const tag of ["p", "figcaption"]) {
			const parent = document.createElement(tag);
			parent.innerHTML = INLINE_IMAGE;
			const media = renderedMedia(parent.firstElementChild);
			expect(media.file).toBe("tiny.avif");
			expect(media.thumbnail).toContain("/tiny.avif");
		}
	});

	test("a file rendered after its field opened is noticed", async () => {
		await import("./dom");
		const { renderedMedia, watchMedia } =
			await import("../src/media/rendered-media");
		const figure = document.createElement("figure");
		figure.innerHTML = `<video><source src="/post/clip.webm"></video>`;
		const seen: (string | null)[] = [];
		const stop = watchMedia(figure, () =>
			seen.push(renderedMedia(figure, "video", "srcHvc1").file),
		);
		figure.innerHTML = VIDEO;
		await Bun.sleep(0);
		expect(seen).toEqual(["clip-hvc1.mp4"]);
		stop?.();
		figure.innerHTML = "";
		await Bun.sleep(0);
		expect(seen).toHaveLength(1);
		expect(watchMedia(null, () => {})).toBeUndefined();
	});
});
