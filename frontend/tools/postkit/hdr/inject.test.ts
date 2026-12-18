import { describe, expect, test } from "bun:test";
import sharp from "sharp";
import { inspectAvif } from "$lib/hdr/gain-map";
import { injectGainMap } from "./inject";
import { sdrAvif } from "./fixture";

const pixels = (bytes: Uint8Array) =>
	sharp(bytes).raw().toBuffer({ resolveWithObject: true });

describe("injectGainMap", () => {
	test("adds a tmap item grouped with the primary image", async () => {
		const source = await sdrAvif();
		expect(inspectAvif(source).gainMap).toBe(false);
		const injected = injectGainMap(source);
		const inspection = inspectAvif(injected);
		expect(inspection).toMatchObject({ avif: true, complete: true });
		expect(inspection.toneMapItems).toEqual([3]);
		expect(inspection.alternativeGroups).toEqual([[3, 1]]);
		expect(inspection.gainMap).toBe(true);
	});

	test("keeps the base image decodable by sharp with identical pixels", async () => {
		const source = await sdrAvif();
		const injected = injectGainMap(source);
		const [before, after] = await Promise.all([
			pixels(source),
			pixels(injected),
		]);
		expect(after.info).toMatchObject({
			width: before.info.width,
			height: before.info.height,
		});
		expect(Buffer.compare(after.data, before.data)).toBe(0);
		const webp = await sharp(injected).webp().toBuffer();
		expect((await sharp(webp).metadata()).format).toBe("webp");
	});
});
