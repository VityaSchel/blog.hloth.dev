import { describe, expect, test } from "bun:test";
import {
	ANIMATED_MESSAGE,
	decideFormat,
	isAnimated,
	misnamedMessage,
	type SourceFacts,
} from "./formats";

const facts = (overrides: Partial<SourceFacts>): SourceFacts => ({
	mimeType: "image/jpeg",
	animated: false,
	hdr: false,
	...overrides,
});

describe("format decisions", () => {
	test("an SDR JPEG (Samsung) encodes through ImageMagick", () => {
		expect(decideFormat(facts({}))).toEqual({
			route: "still",
			decoder: "magick",
		});
	});

	test("an iPhone JPEG with a gain map takes the HDR path", () => {
		expect(decideFormat(facts({ hdr: true }))).toEqual({ route: "hdr" });
	});

	test("HEIC decodes through ImageIO because ImageMagick has no HEIC coder", () => {
		expect(decideFormat(facts({ mimeType: "image/heic" }))).toEqual({
			route: "still",
			decoder: "imageio",
		});
		expect(decideFormat(facts({ mimeType: "image/heif" }))).toEqual({
			route: "still",
			decoder: "imageio",
		});
	});

	test("an HDR HEIC takes the HDR path", () => {
		expect(
			decideFormat(facts({ mimeType: "image/heic", hdr: true })).route,
		).toBe("hdr");
	});

	test.each(["image/png", "image/webp", "image/gif"])(
		"a still %s encodes through ImageMagick",
		(mimeType) => {
			expect(decideFormat(facts({ mimeType }))).toEqual({
				route: "still",
				decoder: "magick",
			});
		},
	);

	test("an SDR AVIF is re-encoded through ImageIO, never copied", () => {
		expect(decideFormat(facts({ mimeType: "image/avif" }))).toEqual({
			route: "still",
			decoder: "imageio",
		});
	});

	test("an HDR AVIF, gain map or not, is re-encoded on the HDR path", () => {
		expect(decideFormat(facts({ mimeType: "image/avif", hdr: true }))).toEqual({
			route: "hdr",
		});
	});

	test("animated images are rejected with a way forward", () => {
		const decision = decideFormat(
			facts({ mimeType: "image/gif", animated: true }),
		);
		expect(decision).toEqual({ route: "reject", message: ANIMATED_MESSAGE });
	});

	test("videos take the video path", () => {
		expect(decideFormat(facts({ mimeType: "video/quicktime" }))).toEqual({
			route: "video",
		});
	});

	test("non-media files are rejected and the message lists what works", () => {
		const decision = decideFormat(facts({ mimeType: "application/pdf" }));
		expect(decision.route).toBe("reject");
		if (decision.route === "reject")
			expect(decision.message).toContain("JPEG, HEIC, PNG, WebP, GIF and AVIF");
	});

	test("a non-media file named like a photo or video couldn't be read", () => {
		for (const extension of [".heic", ".avif", ".jpg", ".mov"])
			expect(
				decideFormat(facts({ mimeType: "text/plain", extension })),
			).toEqual({ route: "reject", message: misnamedMessage(extension) });
		expect(misnamedMessage(".heic")).toBe(
			"This file couldn't be read. Its name ends in .heic, but it isn't a photo or a video.",
		);
		const plain = decideFormat(
			facts({ mimeType: "text/plain", extension: ".txt" }),
		);
		if (plain.route === "reject")
			expect(plain.message).toStartWith("This file isn't an image or a video.");
	});

	test("SVG is rejected with a reason", () => {
		expect(decideFormat(facts({ mimeType: "image/svg+xml" })).route).toBe(
			"reject",
		);
	});

	test("other image types ImageIO reads go through ImageIO", () => {
		expect(decideFormat(facts({ mimeType: "image/jxl" }))).toEqual({
			route: "still",
			decoder: "imageio",
		});
	});
});

describe("animation detection from exiftool records", () => {
	test("GIF frame counts", () => {
		expect(isAnimated({ "GIF:FrameCount": 2 })).toBe(true);
		expect(isAnimated({ "GIF:FrameCount": 1 })).toBe(false);
		expect(isAnimated({ "File:MIMEType": "image/gif" })).toBe(false);
	});

	test("animated WebP carries a loop count", () => {
		expect(isAnimated({ "RIFF:AnimationLoopCount": 0 })).toBe(true);
		expect(isAnimated({ "RIFF:ImageWidth": 400 })).toBe(false);
	});

	test("APNG and AVIF sequences", () => {
		expect(isAnimated({ "File:MIMEType": "image/apng" })).toBe(true);
		expect(isAnimated({ "PNG:AnimationFrames": 2 })).toBe(true);
		expect(isAnimated({ "QuickTime:MajorBrand": "avis" })).toBe(true);
		expect(isAnimated({ "QuickTime:MajorBrand": "avif" })).toBe(false);
	});
});
