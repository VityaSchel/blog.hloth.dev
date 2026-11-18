import { describe, expect, test } from "bun:test";
import { friendlyError } from "./errors";
import { Canceled } from "./cancel";
import { Rejected } from "./progress";
import { ANIMATED_MESSAGE } from "./formats";

describe("upload error messages", () => {
	test("format rejections pass through unchanged", () => {
		expect(friendlyError(new Rejected(ANIMATED_MESSAGE)).message).toBe(
			ANIMATED_MESSAGE,
		);
	});

	test("cancellation reads as canceled", () => {
		expect(friendlyError(new Canceled()).message).toBe("Upload canceled.");
	});

	test("a missing tool names it and points at the doctor", () => {
		const { message } = friendlyError(
			new Error("postkit: avifenc exited 127\nError: spawn avifenc ENOENT"),
		);
		expect(message).toContain("(avifenc)");
		expect(message).toContain("postkit doctor");
	});

	test("ImageMagick without a coder suggests exporting", () => {
		const { message, detail } = friendlyError(
			new Error(
				"postkit: magick -> avifenc failed (1/1)\nmagick: unable to load module 'heic.la'\nmagick: no decode delegate for this image format `x.heic'",
			),
		);
		expect(message).toContain("Export it as JPEG or PNG");
		expect(detail).toContain("no decode delegate");
	});

	test("unknown failures keep the last meaningful tool line, capped", () => {
		const { message } = friendlyError(
			new Error(`postkit: avifenc exited 1\n${"x".repeat(400)}`),
		);
		expect(message.startsWith("Conversion failed: xxx")).toBe(true);
		expect(message.length).toBeLessThanOrEqual(180);
	});

	test("a truncated JPEG reads as damaged, not as a raw tool line", () => {
		const { message, retry } = friendlyError(
			new Error(
				"postkit: magick -> avifenc failed (1/1)\nmagick: Premature end of JPEG file `/var/folders/x/upload.jpg' @ warning/jpeg.c/JPEGWarningHandler/433.",
			),
		);
		expect(message).toBe(
			"This file couldn't be read. It may be damaged or not an image.",
		);
		expect(retry).toBe(false);
	});

	test("unreadable files say so", () => {
		expect(
			friendlyError(new Error("postkit: exiftool exited 1\nUnknown file type"))
				.message,
		).toContain("couldn't be read");
	});

	test("a name too long for the disk asks for a shorter name, without temp paths", () => {
		const { message, retry } = friendlyError(
			new Error(
				`ENAMETOOLONG: name too long, open '/var/folders/gg/T/postkit-v7an1o/${"L".repeat(300)}.png'`,
			),
		);
		expect(message).toContain("Rename the file");
		expect(message).not.toContain("/var/folders");
		expect(retry).toBe(false);
	});

	test("unknown failures never show absolute paths", () => {
		const { message } = friendlyError(
			new Error(
				"postkit: avifenc exited 1\nfailed to open /private/tmp/x/y/z.png",
			),
		);
		expect(message).toContain("…/z.png");
		expect(message).not.toContain("/private/tmp");
	});

	test("a rejection keeps its own log as the detail", () => {
		const error = new Rejected(
			"Not a photo.",
			"postkit: rejected upload.heic: exiftool reports text/plain",
		);
		expect(friendlyError(error)).toEqual({
			message: "Not a photo.",
			detail: "postkit: rejected upload.heic: exiftool reports text/plain",
			retry: false,
		});
		expect(friendlyError(new Rejected("Not a photo.")).detail).toBe(
			"Not a photo.",
		);
	});

	test("deterministic failures offer no retry, transient ones do", () => {
		expect(friendlyError(new Rejected(ANIMATED_MESSAGE)).retry).toBe(false);
		expect(friendlyError(new Error("postkit: exiftool exited 1")).retry).toBe(
			false,
		);
		expect(
			friendlyError(new Error("postkit: output does not decode")).retry,
		).toBe(false);
		expect(friendlyError(new Error("ENOSPC: no space left")).retry).toBe(true);
		expect(friendlyError(new Error("postkit: avifenc exited 9")).retry).toBe(
			true,
		);
	});

	test("a damaged video container or cut-short PNG reads as damaged without retry", () => {
		const banner =
			"ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers\n  built with Apple clang\n  configuration: --prefix=/opt\n  libavutil      60.  8.100";
		const ffmpeg = friendlyError(
			new Error(
				`postkit: ffmpeg exited 183\n${banner}\n[in#0 @ 0x1] moov atom not found\nError opening input files: Invalid data found when processing input`,
			),
		);
		const magick = friendlyError(
			new Error(
				"postkit: magick exited 1\nmagick: Expected 8 bytes; found 2 bytes `/tmp/a/b/upload.png' @ warning/png.c/MagickPNGWarningHandler/1531.",
			),
		);
		for (const result of [ffmpeg, magick]) {
			expect(result.message).toContain("damaged or cut short");
			expect(result.retry).toBe(false);
		}
	});

	test("other ffmpeg failures skip the version banner", () => {
		const { message } = friendlyError(
			new Error(
				"postkit: ffmpeg exited 1\nffmpeg version 9.0.2 Copyright\n  built with clang\n  configuration: --x\nUnknown encoder 'libsvtav1'",
			),
		);
		expect(message).toBe("Conversion failed: Unknown encoder 'libsvtav1'");
	});
});
