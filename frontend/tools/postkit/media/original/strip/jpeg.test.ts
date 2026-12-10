import { describe, expect, test } from "bun:test";
import { ascii, concat, text, u32 } from "./bytes";
import { minimalExif, neededExif } from "./exif";
import { stripBytes } from "./index";
import { gainMapsIn } from "./jpeg";
import { parseJpeg, segment } from "./jpeg-segments";
import { mpfPayload, readMpf } from "./mpf";
import { gainMapPacket, gainMapProperties } from "./xmp";

const marker = (...codes: number[]) => new Uint8Array(codes);
const XMP = "http://ns.adobe.com/xap/1.0/\0";
const PIXELS = concat(
	segment(0xdb, text("quantization")),
	segment(0xda, text("scan")),
	marker(1, 2, 0xff, 0, 3, 0xff, 0xd0, 4),
);
const jpeg = (...segments: Uint8Array[]) =>
	concat(marker(0xff, 0xd8), ...segments, PIXELS, marker(0xff, 0xd9));

const rdf = (attributes: string, body = "") =>
	text(
		`${XMP}<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Private Tool"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description ${attributes}>${body}</rdf:Description></rdf:RDF></x:xmpmeta>`,
	);

const CONTAINER = "http://ns.google.com/photos/1.0/container/";
const ULTRA_HDR = rdf(
	`xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" xmlns:Container="${CONTAINER}" xmlns:dc="http://purl.org/dc/elements/1.1/" dc:title="Private title" hdrgm:Version="1.0"`,
);
const GAIN_MAP = rdf(
	'xmlns:tone="http://ns.adobe.com/hdr-gain-map/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/" tone:Version="1.0" tone:GainMapMax="2.3" dc:title="Private title"',
	"<tone:Gamma><rdf:Seq><rdf:li>1.1</rdf:li><rdf:li>1.2</rdf:li><rdf:li>1.3</rdf:li></rdf:Seq></tone:Gamma><tone:Note>Private note</tone:Note>",
);

describe("JPEG", () => {
	test("keeps only pixels, ICC, Adobe and orientation", () => {
		const exif = concat(
			text("Exif\0\0"),
			minimalExif({ orientation: 8, apple: null })!,
		);
		const icc = text("ICC_PROFILE\0\x01\x01profile");
		const adobe = concat(text("Adobe"), marker(0, 100, 0, 0, 0, 0, 1));
		const clean = stripBytes(
			jpeg(
				segment(0xe1, exif),
				segment(0xe1, rdf('xmlns:dc="x" dc:title="Private"')),
				segment(0xe2, icc),
				segment(0xe4, text("Private vendor data")),
				segment(0xeb, text("jumbf Private c2pa")),
				segment(0xed, text("Photoshop 3.0\0 Private")),
				segment(0xee, concat(adobe, text("Private tail"))),
				segment(0xfe, text("Private comment")),
			),
		);
		expect(ascii(clean)).not.toContain("Private");
		expect(parseJpeg(clean).segments.map((s) => s.marker)).toEqual([
			0xe1, 0xe2, 0xee, 0xdb, 0xda,
		]);
		expect(clean.slice(-PIXELS.length - 2, -2)).toEqual(PIXELS);
		expect(stripBytes(clean)).toEqual(clean);
	});

	test("drops trailers and other embedded pictures, and repoints the gain map", () => {
		const depth = jpeg(segment(0xe1, rdf('xmlns:dc="x" dc:title="Private"')));
		const map = jpeg(
			segment(0xe1, GAIN_MAP),
			segment(0xfe, text("Private encoder")),
		);
		const head = (
			images: { attribute: number; size: number; offset: number }[],
		) => jpeg(segment(0xe1, ULTRA_HDR), segment(0xe2, mpfPayload(images)));
		const row = (offset: number) => ({ attribute: 0, size: 1, offset });
		const size = head([row(0), row(1), row(1)]).length;
		const base = 2 + ULTRA_HDR.length + 4 + 4 + 4;
		const source = concat(
			head([row(0), row(size - base), row(size - base + depth.length)]),
			depth,
			map,
			text("Private motion video"),
		);
		expect(gainMapsIn(source, parseJpeg(source))).toHaveLength(1);
		const clean = stripBytes(source);
		const primary = parseJpeg(clean);
		const [found, ...others] = gainMapsIn(clean, primary);
		expect(others).toEqual([]);
		expect([found.image.start, found.image.end]).toEqual([
			primary.end,
			clean.length,
		]);
		expect(ascii(clean)).not.toContain("Private");
		expect(ascii(clean)).toContain(
			`Item:Semantic="GainMap" Item:Mime="image/jpeg" Item:Length="${clean.length - primary.end}"`,
		);
		expect(stripBytes(clean)).toEqual(clean);
	});
});

describe("gain-map XMP", () => {
	test("keeps numbers under their real names and nothing else", () => {
		const properties = gainMapProperties(GAIN_MAP);
		expect([...properties]).toEqual([
			["hdrgm:Version", ["1.0"]],
			["hdrgm:GainMapMax", ["2.3"]],
			["hdrgm:Gamma", ["1.1", "1.2", "1.3"]],
		]);
		expect([...gainMapProperties(gainMapPacket(properties))]).toEqual([
			...properties,
		]);
	});
});

describe("Exif", () => {
	test("needs nothing for an upright picture", () => {
		expect(minimalExif({ orientation: 1, apple: null })).toBeNull();
		expect(neededExif(text("garbage")).orientation).toBe(1);
	});

	test("carries Apple's two headroom numbers when asked", () => {
		const apple = { headroom: u32(67631, 73801), gain: u32(3329, 541514) };
		const tiff = minimalExif({ orientation: 6, apple })!;
		expect(neededExif(tiff)).toEqual({ orientation: 6, apple });
	});
});

test("MPF entries read back", () => {
	const images = [
		{ attribute: 0x030000, size: 10, offset: 0 },
		{ attribute: 5, size: 20, offset: 30 },
	];
	expect(readMpf(mpfPayload(images))).toEqual(images);
});
