import { describe, expect, test } from "bun:test";
import { inspectAvif } from "$lib/hdr/gain-map";
import { scanItems } from "$lib/hdr/item-sizes";
import {
	box,
	concat,
	ftyp,
	fullBox,
	iinf,
	infe,
	mdat,
	meta,
	pitm,
	u16,
	u32,
	u8,
	uint,
} from "./boxes";
import { gainMapFile } from "./gain-map-boxes";
import { writeLocations } from "./meta-parts";

const avifBrand = () => ftyp("avif", "mif1", "miaf");

const wideLocations = () =>
	fullBox(
		"iloc",
		2,
		0,
		u8(0x48),
		u8(0x04),
		u32(2),
		concat(u32(70000), u16(0), u16(0), u16(1)),
		concat(u32(7), uint(0, 4), uint(2 ** 33, 8)),
		concat(u32(70001), u16(0), u16(0), u16(2)),
		concat(u32(0), uint(0, 4), uint(5, 8)),
		concat(u32(1), uint(5, 4), uint(9, 8)),
	);

describe("scanItems sizes", () => {
	test("sums every extent of an item, including idat items", () => {
		const bytes = concat(
			avifBrand(),
			meta(
				pitm(1),
				writeLocations(
					[
						{
							id: 1,
							method: 0,
							base: 0,
							extents: [{ offset: 0, length: 100 }],
						},
						{
							id: 2,
							method: 0,
							base: 0,
							extents: [
								{ offset: 100, length: 30 },
								{ offset: 140, length: 12 },
							],
						},
						{ id: 3, method: 1, base: 0, extents: [{ offset: 0, length: 22 }] },
					],
					0,
				),
				iinf(infe(1, "av01"), infe(2, "av01", 1), infe(3, "tmap")),
				box("idat", new Uint8Array(22)),
			),
			mdat(152),
		);
		expect(scanItems(bytes).sizes).toEqual(
			new Map([
				[1, 100],
				[2, 42],
				[3, 22],
			]),
		);
	});

	test("reads version 2 locations with 32-bit ids, extent indexes and 64-bit lengths", () => {
		const bytes = concat(avifBrand(), meta(pitm(1), wideLocations()));
		expect(scanItems(bytes).sizes).toEqual(
			new Map([
				[70000, 2 ** 33],
				[70001, 14],
			]),
		);
	});

	test("matches the base and gain map items the detector pairs", () => {
		const bytes = gainMapFile();
		const inspection = inspectAvif(bytes);
		const sizes = scanItems(bytes).sizes;
		expect(sizes.get(inspection.primaryItem!)).toBe(16);
		expect(sizes.get(inspection.gainMapItem!)).toBe(16);
		expect(sizes.get(inspection.toneMapItem!)).toBeGreaterThan(0);
	});

	test("returns no sizes for a file without a meta box", () => {
		expect(scanItems(concat(avifBrand(), mdat(8))).sizes.size).toBe(0);
	});
});
