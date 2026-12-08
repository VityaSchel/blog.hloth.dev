import { describe, expect, test } from "bun:test";
import path from "node:path";
import sharp from "sharp";
import { inspectAvif } from "$lib/hdr/gain-map";
import { BoxReader } from "$lib/hdr/isobmff";
import { parseLocations } from "$lib/hdr/item-boxes";
import { avifColourOf, withDisplayP3Profile } from "./avif-colour";
import { DISPLAY_P3_ICC } from "./display-p3-icc";

const fixture = async (name: string) =>
	new Uint8Array(
		await Bun.file(path.join(import.meta.dir, "fixtures", name)).arrayBuffer(),
	);

const displayP3 = await fixture("display-p3-nclx.avif");
const srgb = await fixture("srgb-nclx.avif");
const displayP3WithIcc = await fixture("display-p3-icc.avif");
const gainMap = await fixture("display-p3-gain-map.avif");

const firstPixel = async (bytes: Uint8Array, ignoreIcc = false) => [
	...(
		await sharp(bytes, { ignoreIcc }).removeAlpha().raw().toBuffer()
	).subarray(0, 3),
];

const expectNear = (actual: number[], expected: number[], tolerance = 3) =>
	actual.forEach((value, channel) =>
		expect(Math.abs(value - expected[channel])).toBeLessThanOrEqual(tolerance),
	);

const itemData = (bytes: Uint8Array) => {
	const reader = new BoxReader(bytes);
	const meta = reader
		.children(0, bytes.length)
		.find((box) => box.type === "meta")!;
	const iloc = reader
		.children(meta.payload + 4, meta.end)
		.find((box) => box.type === "iloc")!;
	return parseLocations(reader, iloc).map(({ id, base, extents }) => ({
		id,
		data: extents.map(({ offset, length }) =>
			Buffer.from(
				bytes.subarray(base + offset, base + offset + length),
			).toString("hex"),
		),
	}));
};

const SRGB_OF_P3_200_60_40 = [217, 42, 23];

describe("avifColourOf", () => {
	test("reads the primary item's nclx and ICC boxes", () => {
		expect(avifColourOf(displayP3)).toEqual({
			nclx: { primaries: 12, transfer: 13, matrix: 6, fullRange: true },
			icc: false,
		});
		expect(avifColourOf(srgb)?.nclx?.primaries).toBe(1);
		expect(avifColourOf(displayP3WithIcc)?.icc).toBe(true);
	});

	test("is null for other formats and broken files", async () => {
		const png = await sharp({
			create: { width: 2, height: 2, channels: 3, background: "#c83c28" },
		})
			.png()
			.toBuffer();
		expect(avifColourOf(png)).toBeNull();
		expect(avifColourOf(new Uint8Array())).toBeNull();
		expect(avifColourOf(displayP3.subarray(0, 200))).toBeNull();
	});
});

describe("withDisplayP3Profile", () => {
	test("adds the Display P3 profile to nclx-only P3 files", async () => {
		const patched = withDisplayP3Profile(displayP3);
		expect(patched.length).toBe(
			displayP3.length + 12 + DISPLAY_P3_ICC.length + 1,
		);
		expect(avifColourOf(patched)).toEqual({
			nclx: { primaries: 12, transfer: 13, matrix: 6, fullRange: true },
			icc: true,
		});
		const { icc } = await sharp(patched).metadata();
		expect(Buffer.from(icc!).equals(Buffer.from(DISPLAY_P3_ICC))).toBe(true);
	});

	test("makes sharp convert P3 pixels to sRGB", async () => {
		expectNear(await firstPixel(displayP3), [200, 60, 40]);
		expectNear(
			await firstPixel(withDisplayP3Profile(displayP3)),
			SRGB_OF_P3_200_60_40,
		);
		expectNear(
			await firstPixel(displayP3WithIcc),
			await firstPixel(withDisplayP3Profile(displayP3)),
			0,
		);
	});

	test("keeps the coded pixels and every item's data", async () => {
		const patched = withDisplayP3Profile(displayP3);
		expect(await firstPixel(patched, true)).toEqual(
			await firstPixel(displayP3, true),
		);
		const before = itemData(displayP3);
		expect(before.length).toBeGreaterThan(1);
		expect(itemData(patched)).toEqual(before);
	});

	test("passes other files through untouched", async () => {
		const jpeg = await sharp({
			create: { width: 2, height: 2, channels: 3, background: "#c83c28" },
		})
			.jpeg()
			.toBuffer();
		const random = Uint8Array.from({ length: 256 }, (_, i) => (i * 73) % 256);
		for (const bytes of [
			srgb,
			displayP3WithIcc,
			jpeg,
			random,
			new Uint8Array(),
		])
			expect(withDisplayP3Profile(bytes)).toBe(bytes);
	});

	test("keeps gain-map files valid", async () => {
		const patched = withDisplayP3Profile(gainMap);
		expect(patched).not.toBe(gainMap);
		const before = inspectAvif(gainMap);
		const after = inspectAvif(patched);
		expect(before.gainMap).toBe(true);
		expect(after.gainMap).toBe(true);
		expect(after.headroom).toBe(before.headroom);
		expect(itemData(patched)).toEqual(itemData(gainMap));
		expectNear(await firstPixel(patched), SRGB_OF_P3_200_60_40);
	});

	test("leaves malformed files alone", () => {
		const truncated = displayP3.subarray(0, displayP3.length / 2);
		const oversizedIpco = displayP3.slice();
		const at = Buffer.from(oversizedIpco).indexOf("ipco") - 4;
		new DataView(oversizedIpco.buffer).setUint32(at, 0xffff);
		const noMeta = displayP3.slice();
		noMeta.set(
			new TextEncoder().encode("junk"),
			Buffer.from(noMeta).indexOf("meta"),
		);
		for (const bytes of [truncated, oversizedIpco, noMeta])
			expect(withDisplayP3Profile(bytes)).toBe(bytes);
	});
});
