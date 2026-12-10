import { ascii, concat, startsWith, text, u16 } from "./bytes";
import { OriginalRefused } from "./refused";

export const SOI = 0xd8;
const [EOI, SOS, COM] = [0xd9, 0xda, 0xfe];
export const XMP_PREFIX = "http://ns.adobe.com/xap/1.0/\0";
const ICC_PREFIX = "ICC_PROFILE\0";
export const ISO_PREFIX = "urn:iso:std:iso:ts:21496:-1\0";
const ADOBE_BYTES = 12;
const APPLE_MPF = "AMPF";
const NEUTRAL_JFIF = concat(
	text("JFIF\0"),
	new Uint8Array([1, 2, 0, 0, 1, 0, 1, 0, 0]),
);

type Segment = { marker: number; bytes: Uint8Array; payload: Uint8Array };
export type JpegImage = { start: number; end: number; segments: Segment[] };

const isApplication = (marker: number) =>
	(marker >= 0xe0 && marker <= 0xef) || marker === COM;
const isRestart = (marker: number) => marker >= 0xd0 && marker <= 0xd7;

const scanEnd = (bytes: Uint8Array, from: number) => {
	for (let at = from; at + 1 < bytes.length; at++)
		if (bytes[at] === 0xff && bytes[at + 1] !== 0 && bytes[at + 1] !== 0xff)
			if (!isRestart(bytes[at + 1])) return at;
	throw new OriginalRefused("This JPEG ends in the middle of its pixels.");
};

export const parseJpeg = (bytes: Uint8Array, start = 0): JpegImage => {
	const segments: Segment[] = [];
	let at = start + 2;
	for (;;) {
		while (bytes[at] === 0xff && bytes[at + 1] === 0xff) at++;
		const marker = bytes[at + 1];
		if (bytes[at] !== 0xff || marker === undefined)
			throw new OriginalRefused("This JPEG's segments can't be read.");
		if (marker === EOI) return { start, end: at + 2, segments };
		const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
		const payload = bytes.subarray(at + 4, end);
		const next = marker === SOS ? scanEnd(bytes, end) : end;
		segments.push({ marker, bytes: bytes.subarray(at, next), payload });
		at = next;
	}
};

export const segment = (marker: number, payload: Uint8Array) =>
	concat(new Uint8Array([0xff, marker]), u16(payload.length + 2), payload);

export const payloads = (image: JpegImage, marker: number, prefix: string) =>
	image.segments
		.filter((s) => s.marker === marker && startsWith(s.payload, prefix))
		.map((s) => s.payload);

export const pixelsOf = (image: JpegImage) =>
	image.segments.filter((s) => !isApplication(s.marker)).map((s) => s.bytes);

export const colourOf = (image: JpegImage) => [
	...payloads(image, 0xe2, ICC_PREFIX).map((icc) => segment(0xe2, icc)),
	...payloads(image, 0xee, "Adobe").map((adobe) =>
		segment(0xee, adobe.slice(0, ADOBE_BYTES)),
	),
];

export const jfifOf = (image: JpegImage, apple = false) =>
	payloads(image, 0xe0, "JFIF\0")
		.slice(0, 1)
		.map((jfif) =>
			segment(
				0xe0,
				concat(
					NEUTRAL_JFIF,
					apple && ascii(jfif, 14, 18) === APPLE_MPF
						? text(APPLE_MPF)
						: text(""),
				),
			),
		);

export const isoOf = (image: JpegImage) =>
	payloads(image, 0xe2, ISO_PREFIX).map((iso) => segment(0xe2, iso));

export const packetsOf = (image: JpegImage) =>
	payloads(image, 0xe1, XMP_PREFIX).map((xmp) =>
		xmp.subarray(XMP_PREFIX.length),
	);

export const close = (parts: Uint8Array[]) =>
	concat(new Uint8Array([0xff, SOI]), ...parts, new Uint8Array([0xff, EOI]));
