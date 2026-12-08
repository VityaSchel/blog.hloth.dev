import { describe, expect, test } from "bun:test";
import path from "node:path";
import sharp from "sharp";
import sharpService from "astro/assets/services/sharp";
import colourManagedService from "./service";

type Transform = Parameters<typeof sharpService.transform>;

const fixture = async (name: string) =>
	new Uint8Array(
		await Bun.file(path.join(import.meta.dir, "fixtures", name)).arrayBuffer(),
	);

const config = {
	service: { entrypoint: "./src/lib/images/service.ts", config: {} },
} as unknown as Transform[2];

const warnings: string[] = [];
const logger = {
	warn: (message: string) => warnings.push(message),
} as unknown as Transform[3];

const run = (
	service: typeof sharpService,
	input: Uint8Array,
	format: "webp" | "png" | "avif",
) =>
	service.transform(
		input,
		{ src: "fixture.avif", width: 8, format, quality: "high" },
		config,
		logger,
	);

const firstPixel = async (bytes: Uint8Array) => [
	...(await sharp(bytes).removeAlpha().raw().toBuffer()).subarray(0, 3),
];

const SRGB_OF_P3_200_60_40 = [217, 42, 23];

describe("colour-managed image service", () => {
	test("is configured as the site's image service", async () => {
		const { default: astroConfig } = await import("../../../astro.config.mjs");
		const service = astroConfig.image?.service;
		expect(service && "entrypoint" in service && service.entrypoint).toBe(
			"./src/lib/images/service.ts",
		);
	});

	for (const format of ["webp", "png", "avif"] as const)
		test(`converts nclx-only Display P3 to sRGB ${format}`, async () => {
			const input = await fixture("display-p3-nclx.avif");
			const { data } = await run(colourManagedService, input, format);
			const pixel = await firstPixel(data);
			pixel.forEach((value, channel) =>
				expect(
					Math.abs(value - SRGB_OF_P3_200_60_40[channel]),
				).toBeLessThanOrEqual(3),
			);
			expect((await sharp(data).metadata()).hasProfile).toBe(false);
		});

	test("matches the stock service for files it leaves alone", async () => {
		for (const name of ["srgb-nclx.avif", "display-p3-icc.avif"]) {
			const input = await fixture(name);
			const stock = await run(sharpService, input, "webp");
			const managed = await run(colourManagedService, input, "webp");
			expect(Buffer.from(managed.data).equals(Buffer.from(stock.data))).toBe(
				true,
			);
		}
	});

	test("falls back to the stock path for malformed input", async () => {
		const input = await fixture("display-p3-nclx.avif");
		const truncated = input.subarray(0, input.length / 2);
		const stock = await run(sharpService, truncated, "webp");
		const managed = await run(colourManagedService, truncated, "webp");
		expect(managed.format).toBe(stock.format);
		expect(Buffer.from(managed.data).equals(Buffer.from(stock.data))).toBe(
			true,
		);
	});
});
