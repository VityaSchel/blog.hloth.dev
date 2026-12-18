import { describe, expect, test } from "bun:test";
import { BoxReader } from "$lib/hdr/isobmff";
import { ascii, concat, text, u16, u32 } from "./bytes";
import { box } from "./heif-boxes";
import { readMeta } from "./heif-items";
import { stripBytes } from "./index";

const GAIN = "urn:com:apple:photo:2020:aux:hdrgainmap";
const DEPTH = "urn:mpeg:hevc:2015:auxid:2";
const VERSION = "<g:HDRGainMapVersion>65536</g:HDRGainMapVersion>";
const packet = (body: string) =>
	text(
		`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:g="http://ns.apple.com/HDRGainMap/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">${body}<dc:title>Private</dc:title></rdf:Description></rdf:RDF></x:xmpmeta>`,
	);

const ITEMS: [id: number, type: string, data: Uint8Array, mime?: string][] = [
	[1, "hvc1", text("primary pixels")],
	[2, "hvc1", text("Private thumbnail")],
	[3, "hvc1", text("gain map pixels")],
	[4, "hvc1", text("Private depth")],
	[5, "Exif", text("\0\0\0\0Private camera")],
	[6, "mime", packet(VERSION), "application/rdf+xml"],
	[7, "mime", packet(""), "application/rdf+xml"],
];
const REFERENCES: [string, number, number][] = [
	["thmb", 2, 1],
	["auxl", 3, 1],
	["auxl", 4, 1],
	["cdsc", 5, 1],
	["cdsc", 6, 3],
	["cdsc", 7, 1],
];
const PROPERTIES = [
	box("ispe", u32(0, 8, 8)),
	box("irot", new Uint8Array([3])),
	box("auxC", u32(0), text(`${DEPTH}\0`)),
	box("auxC", u32(0), text(`${GAIN}\0`)),
	box("udes", u32(0), text("Private description\0")),
];
const USED: Record<number, number[]> = { 1: [1, 2, 5], 3: [1, 4], 4: [1, 3] };

const heif = () => {
	const ftyp = box("ftyp", text("heic"), u32(0), text("mif1heic"));
	const meta = (at: number) => {
		let offset = at;
		const rows = ITEMS.map(([id, , data]) => {
			const row = concat(u16(id, 0, 0, 1), u32(offset, data.length));
			offset += data.length;
			return row;
		});
		const entries = Object.entries(USED).map(([id, used]) =>
			concat(u16(Number(id)), new Uint8Array([used.length, ...used])),
		);
		return box(
			"meta",
			u32(0),
			box("hdlr", u32(0, 0), text("pict"), u32(0, 0, 0), text("Private\0")),
			box("pitm", u32(0), u16(1)),
			box("iloc", u32(0x01000000), new Uint8Array([0x44, 0]), u16(7), ...rows),
			box(
				"iinf",
				u32(0),
				u16(7),
				...ITEMS.map(([id, type, , mime]) =>
					box(
						"infe",
						u32(0x02000000),
						u16(id, 0),
						text(`${type}Private name\0${mime ? `${mime}\0` : ""}`),
					),
				),
			),
			box(
				"iref",
				u32(0),
				...REFERENCES.map(([type, from, to]) => box(type, u16(from, 1, to))),
			),
			box(
				"iprp",
				box("ipco", ...PROPERTIES),
				box("ipma", u32(0, entries.length), ...entries),
			),
		);
	};
	const at = ftyp.length + meta(0).length + 8;
	return concat(
		ftyp,
		meta(at),
		box("mdat", ...ITEMS.map(([, , data]) => data)),
		box("free", text("Private motion photo")),
	);
};

describe("HEIF", () => {
	const clean = stripBytes(heif());
	const reader = new BoxReader(clean);
	const top = reader.children(0, clean.length);
	const meta = readMeta(reader, top[1]);

	test("keeps the picture, its turn and its gain map", () => {
		expect(top.map(({ type }) => type)).toEqual(["ftyp", "meta", "mdat"]);
		expect(meta.items.map(({ id }) => id)).toEqual([1, 3, 6]);
		expect(meta.references).toEqual([
			{ type: "auxl", from: 3, to: [1] },
			{ type: "cdsc", from: 6, to: [3] },
		]);
		expect(meta.properties.map(({ type }) => type)).toEqual([
			"ispe",
			"irot",
			"auxC",
		]);
		const [extent] = meta.locations.get(1)!.extents;
		expect(ascii(clean, extent.offset, extent.offset + extent.length)).toBe(
			"primary pixels",
		);
		expect(ascii(clean)).toContain(
			"<HDRGainMap:HDRGainMapVersion>65536</HDRGainMap:HDRGainMapVersion>",
		);
	});

	test("drops thumbnails, depth, Exif, names and trailing boxes", () => {
		expect(ascii(clean)).not.toContain("Private");
		expect(stripBytes(clean)).toEqual(clean);
	});
});
