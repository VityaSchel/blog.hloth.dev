import { describe, expect, test } from "bun:test";
import { crc32 } from "node:zlib";
import { ascii, concat, text, u32, viewOf } from "./bytes";
import { stripBytes } from "./index";

const marker = (...codes: number[]) => new Uint8Array(codes);

describe("PNG, WebP and GIF", () => {
	const chunk = (type: string, data: Uint8Array) => {
		const body = concat(text(type), data);
		return concat(u32(data.length), body, u32(crc32(body)));
	};
	const signature = marker(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

	test("PNG drops text, Apple's index and anything after the end", () => {
		const clean = stripBytes(
			concat(
				signature,
				chunk("IHDR", u32(1, 1)),
				chunk("iCCP", text("Private display\0\0data")),
				chunk("tEXt", text("Author\0Private")),
				chunk("iDOT", u32(1)),
				chunk("pHYs", u32(1)),
				chunk("IDAT", text("pixels")),
				chunk("IEND", text("")),
				text("Private tail"),
			),
		);
		expect(clean).toEqual(
			concat(
				signature,
				chunk("IHDR", u32(1, 1)),
				chunk("iCCP", text("icc\0\0data")),
				chunk("IDAT", text("pixels")),
				chunk("IEND", text("")),
			),
		);
	});

	test("an unknown critical PNG chunk is refused", () => {
		const odd = concat(
			signature,
			chunk("CgBI", u32(1)),
			chunk("IEND", text("")),
		);
		expect(() => stripBytes(odd)).toThrow(/CgBI chunk/);
	});

	test("WebP clears its Exif and XMP flags with the chunks", () => {
		const part = (type: string, data: Uint8Array) => {
			const size = new Uint8Array(4);
			viewOf(size).setUint32(0, data.length, true);
			return concat(text(type), size, data, new Uint8Array(data.length % 2));
		};
		const body = concat(
			text("WEBP"),
			part("VP8X", marker(0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0)),
			part("ICCP", text("icc")),
			part("VP8 ", text("pixels")),
			part("EXIF", text("Private")),
			part("XMP ", text("Private")),
		);
		const clean = stripBytes(part("RIFF", body));
		expect(ascii(clean)).not.toContain("Private");
		expect(clean[20]).toBe(0x20);
		expect(viewOf(clean).getUint32(4, true)).toBe(clean.length - 8);
	});

	test("GIF keeps its loop and drops comments", () => {
		const head = concat(text("GIF89a"), marker(1, 0, 1, 0, 0, 0, 0));
		const loop = concat(
			marker(0x21, 0xff, 11),
			text("NETSCAPE2.0"),
			marker(3, 1, 0, 0, 0),
		);
		const picture = marker(0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 1, 0x44, 0);
		const comment = concat(marker(0x21, 0xfe, 7), text("Private"), marker(0));
		expect(
			stripBytes(
				concat(head, comment, loop, picture, marker(0x3b), text("Private")),
			),
		).toEqual(concat(head, loop, picture, marker(0x3b)));
	});
});

test("a file that isn't a picture is refused", () => {
	expect(() => stripBytes(text("just some plain text here"))).toThrow(
		/isn't a picture/,
	);
});
