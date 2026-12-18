import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateFixtures, type Fixtures } from "./fixtures/generate";
import { canGenerateFixtures } from "./hdr/ready";
import { probe } from "./probe";
import { runOrThrow } from "./toolchain";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-probe-"));
let fixtures: Fixtures;

beforeAll(async () => {
	if (canGenerateFixtures())
		fixtures = await generateFixtures(workspace, 800, 600);
}, 60_000);

afterAll(() => rm(workspace, { recursive: true, force: true }));

describe.skipIf(!canGenerateFixtures())("probe classification", () => {
	test("an Ultra HDR JPEG is an HDR source with its headroom", async () => {
		const result = await probe(fixtures.ultraHdr);
		expect(result.kind).toBe("still");
		expect(result.hdr).toMatchObject({ width: 800, height: 600 });
		expect(result.hdr!.headroom).toBeGreaterThan(1);
	});

	test("an Apple gain-map HEIC is an HDR source", async () => {
		const result = await probe(fixtures.appleHeic);
		expect(result.hdr!.headroom).toBeGreaterThan(1);
	});

	test("an EXIF-rotated source reports oriented dimensions", async () => {
		const result = await probe(fixtures.rotated);
		expect(result.hdr).toMatchObject({ width: 600, height: 800 });
	});

	test("a JPEG with MPF but no gain map stays a plain still", async () => {
		const start = await runOrThrow([
			"exiftool",
			"-s3",
			"-MPImageStart",
			fixtures.mpfJpeg,
		]);
		expect(Number(start.trim())).toBeGreaterThan(0);
		const result = await probe(fixtures.mpfJpeg);
		expect(result.kind).toBe("still");
		expect(result.hdr).toBeUndefined();
	});

	test("an SDR PNG stays a plain still", async () => {
		expect((await probe(fixtures.sdrPng)).hdr).toBeUndefined();
	});
});
