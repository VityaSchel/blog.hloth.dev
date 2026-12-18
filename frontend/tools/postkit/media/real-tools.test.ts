import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { ingest } from "./index";
import { verify } from "./verify";
import { probe } from "./probe";
import { hdrPipelineReady } from "./hdr/ready";
import {
	alternateHeadroomOf,
	checkGainMaps,
	HEADROOM_TOLERANCE,
} from "./hdr/gain-map";
import { friendlyError } from "./errors";
import {
	buildTaggedInputs,
	REAL_GAIN_MAP_AVIF,
	type TaggedInputs,
} from "./fixtures/tagged-inputs";

const ready = (await hdrPipelineReady()) && existsSync(REAL_GAIN_MAP_AVIF);
const workspace = await mkdtemp(path.join(tmpdir(), "postkit-real-tools-"));
let inputs: TaggedInputs;

beforeAll(async () => {
	if (ready) inputs = await buildTaggedInputs(path.join(workspace, "in"));
}, 120_000);

afterAll(() => rm(workspace, { recursive: true, force: true }));

const CONTENT_NAME = /^[0-9a-f]{16}\.avif$/;

const stage = async (source: string, name: string) => {
	const staged = path.join(workspace, "staged", name, path.basename(source));
	await Bun.write(staged, Bun.file(source));
	return staged;
};

const reencode = async (source: string, name: string) => {
	const result = await ingest(
		await stage(source, name),
		path.join(workspace, "posts", name),
		undefined,
		path.join(workspace, "originals"),
	);
	return { ...result, primary: result.outputs[0] };
};

const sameBytes = async (a: string, b: string) =>
	Buffer.compare(
		Buffer.from(await Bun.file(a).bytes()),
		Buffer.from(await Bun.file(b).bytes()),
	) === 0;

const cases = [
	["64-px JPEG", "jpeg", "still"],
	["PNG", "png", "still"],
	["HEIC", "heic", "still"],
	["SDR AVIF", "sdrAvif", "still"],
	["gain-map AVIF", "gainMapAvif", "hdr"],
] as const;

describe.skipIf(!ready)("[integration] every format is re-encoded", () => {
	for (const [label, key, kind] of cases)
		test(`${label} comes out re-encoded, renamed and clean`, async () => {
			const source = inputs[key];
			expect((await verify(source)).clean).toBe(false);
			const { plan: used, primary } = await reencode(source, key);
			expect(used.kind).toBe(kind);
			expect(path.basename(primary)).toMatch(CONTENT_NAME);
			expect(await sameBytes(primary, source)).toBe(false);
			const verification = await verify(primary);
			expect(verification.findings).toEqual([]);
			expect(verification.clean).toBe(true);
		}, 60_000);

	const keepsHeadroom = async (source: string, name: string) => {
		const before = await alternateHeadroomOf(source);
		const result = await reencode(source, name);
		const after = await alternateHeadroomOf(result.primary);
		expect(before).toBeGreaterThan(0);
		expect(after).not.toBeNull();
		expect(Math.abs(after! - before!)).toBeLessThanOrEqual(HEADROOM_TOLERANCE);
		expect(Math.log2(result.headroom!)).toBeCloseTo(after!, 3);
		return result.plan.kind === "hdr"
			? result.plan.jobs.flat().map(([tool, verb]) => `${tool} ${verb}`)
			: [];
	};

	test("an untouched gain-map AVIF is rebuilt through ImageIO", async () => {
		const tools = await keepsHeadroom(REAL_GAIN_MAP_AVIF, "imageio");
		expect(tools).toContain("hdr-pair pair");
		expect(tools).not.toContain("avifgainmaputil tonemap");
	}, 60_000);

	test("a gain-map AVIF whose metadata hides the map from ImageIO is tone mapped", async () => {
		const probed = await probe(await stage(inputs.gainMapAvif, "probe"));
		expect(probed.gainMap?.tonemap?.width).toBe(680);
		const tools = await keepsHeadroom(inputs.gainMapAvif, "tonemap");
		expect(tools).toContain("avifgainmaputil tonemap");
		expect(tools).not.toContain("hdr-pair pair");
	}, 60_000);

	test("an output without a gain map, or with a different headroom, is refused", async () => {
		const { primary } = await reencode(inputs.sdrAvif, "no-gain-map");
		const missing = await checkGainMaps([primary], {
			stops: 2,
			exact: true,
		}).catch((error: unknown) => error);
		expect(friendlyError(missing).message).toStartWith(
			"Couldn't keep the HDR gain map",
		);
		const hdr = path.join(workspace, "hdr-copy.avif");
		await copyFile(inputs.gainMapAvif, hdr);
		const stops = (await alternateHeadroomOf(hdr))!;
		const drifted = checkGainMaps([hdr], { stops: stops + 0.2, exact: true });
		await expect(drifted).rejects.toThrow("gain map lost");
		await expect(
			checkGainMaps([hdr], { stops: stops + 0.2, exact: false }),
		).resolves.toBeUndefined();
	}, 60_000);
});
