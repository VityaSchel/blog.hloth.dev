import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { inspectAvif, readHead } from "$lib/hdr/gain-map";
import {
	altr,
	concat,
	fourcc,
	ftyp,
	fullBox,
	grpl,
	iinf,
	infe,
	mdat,
	meta,
	pitm,
	u16,
	u32,
	u8,
} from "./boxes";
import { gainMapFile } from "./gain-map-boxes";

const avifBrand = () => ftyp("avif", "mif1", "miaf");

const sdrMeta = () => meta(pitm(1), iinf(infe(1, "av01")));

describe("inspectAvif", () => {
	test("reports no gain map for a plain AVIF", () => {
		const result = inspectAvif(concat(avifBrand(), sdrMeta(), mdat(32)));
		expect(result).toMatchObject({
			avif: true,
			toneMapBrand: false,
			complete: true,
			primaryItem: 1,
			toneMapItems: [],
			alternativeGroups: [],
			headroom: null,
			gainMap: false,
		});
	});

	test("finds a tmap item paired with the base in an altr group", () => {
		const result = inspectAvif(gainMapFile());
		expect(result.toneMapItems).toEqual([3]);
		expect(result.alternativeGroups).toEqual([[3, 1]]);
		expect(result.gainMap).toBe(true);
	});

	test("reads version 3 infe entries with 32-bit item ids", () => {
		const wideInfe = fullBox(
			"infe",
			3,
			0,
			u32(70000),
			u16(0),
			fourcc("tmap"),
			u8(0),
		);
		const bytes = concat(
			avifBrand(),
			meta(pitm(1), iinf(infe(1, "av01"), wideInfe), grpl(altr(9, 70000, 1))),
		);
		expect(inspectAvif(bytes).toneMapItems).toEqual([70000]);
	});

	test("ignores a tmap item that no altr group lists", () => {
		const bytes = concat(
			avifBrand(),
			meta(pitm(1), iinf(infe(1, "av01"), infe(3, "tmap"))),
		);
		const result = inspectAvif(bytes);
		expect(result.toneMapItems).toEqual([3]);
		expect(result.gainMap).toBe(false);
	});

	test("treats a file cut inside the meta box as having no gain map", () => {
		const whole = gainMapFile();
		const cut = whole.subarray(0, avifBrand().length + 60);
		const result = inspectAvif(cut);
		expect(result.complete).toBe(false);
		expect(result.gainMap).toBe(false);
	});

	test("still detects the gain map when only mdat is cut off", () => {
		const whole = concat(gainMapFile(), mdat(4096));
		const cut = whole.subarray(0, whole.length - 4000);
		const result = inspectAvif(cut);
		expect(result.complete).toBe(true);
		expect(result.gainMap).toBe(true);
	});

	test("rejects a non-AVIF ftyp even with a tmap item", () => {
		const bytes = concat(
			ftyp("heic", "mif1", "heic", "tmap"),
			gainMapFile().subarray(ftyp("avif", "mif1", "miaf", "tmap").length),
		);
		expect(inspectAvif(bytes)).toMatchObject({ avif: false, gainMap: false });
	});

	test("rejects bytes that are not ISOBMFF at all", () => {
		const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
		expect(inspectAvif(png).gainMap).toBe(false);
		expect(inspectAvif(new Uint8Array()).gainMap).toBe(false);
	});
});

describe("readHead", () => {
	test("reads at most the requested prefix", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "hdr-head-"));
		const file = path.join(directory, "big.avif");
		try {
			await writeFile(file, concat(gainMapFile(), mdat(100_000)));
			const head = await readHead(file);
			expect(head.length).toBe(64 * 1024);
			expect(inspectAvif(head).gainMap).toBe(true);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
