import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { inspectAvif, inspectAvifFile } from "$lib/hdr/gain-map";
import { gainMapFile, type Transform } from "./gain-map-boxes";

describe("gain map rules", () => {
	test("accepts a complete tmap layout and reads the alternate headroom", () => {
		const result = inspectAvif(gainMapFile());
		expect(result).toMatchObject({
			avif: true,
			toneMapBrand: true,
			complete: true,
			primaryItem: 1,
			toneMapItem: 3,
			gainMapItem: 2,
			headroom: 1.5,
			gainMap: true,
		});
	});

	test("requires the tmap brand in ftyp", () => {
		const result = inspectAvif(
			gainMapFile({ brands: ["avif", "mif1", "miaf"] }),
		);
		expect(result).toMatchObject({ toneMapBrand: false, gainMap: false });
	});

	test("requires the tmap item first in the altr group", () => {
		expect(inspectAvif(gainMapFile({ group: [1, 3] })).gainMap).toBe(false);
		expect(inspectAvif(gainMapFile({ group: [3, 2] })).gainMap).toBe(false);
	});

	test("requires dimg from tmap to the primary item and the gain map", () => {
		for (const dimg of [[2, 1], [1], [1, 1], [1, 2, 2]])
			expect(inspectAvif(gainMapFile({ dimg })).gainMap).toBe(false);
	});

	test("rejects transform properties on any of the three items", () => {
		const transforms: Transform[] = ["irot", "imir", "clap", "pasp"];
		for (const transform of transforms)
			for (const item of [1, 2, 3]) {
				const result = inspectAvif(
					gainMapFile({ transforms: { [item]: transform } }),
				);
				expect(result.transformedItems).toEqual([item]);
				expect(result.gainMap).toBe(false);
			}
	});

	test("requires an alternate headroom above zero", () => {
		const flat = inspectAvif(gainMapFile({ alternate: [0, 1] }));
		expect(flat).toMatchObject({ headroom: 0, gainMap: false });
		const undefinedRatio = inspectAvif(gainMapFile({ alternate: [1, 0] }));
		expect(undefinedRatio).toMatchObject({ headroom: null, gainMap: false });
	});

	test("reads a tmap payload stored in mdat", () => {
		const result = inspectAvif(gainMapFile({ payloadGap: 100 }));
		expect(result).toMatchObject({ headroom: 1.5, gainMap: true });
	});

	test("reads a tmap payload that lies beyond the probed head", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "hdr-rules-"));
		const file = path.join(directory, "far.avif");
		try {
			await writeFile(file, gainMapFile({ payloadGap: 70_000 }));
			expect(
				inspectAvif(gainMapFile({ payloadGap: 70_000 }).subarray(0, 65536)),
			).toMatchObject({ headroom: null, gainMap: false });
			const result = await inspectAvifFile(file);
			expect(result).toMatchObject({ headroom: 1.5, gainMap: true });
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
