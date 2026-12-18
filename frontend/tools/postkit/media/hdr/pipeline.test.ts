import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { generateFixtures, type Fixtures } from "../fixtures/generate";
import { ingest } from "../index";
import { combineSupportsJobs } from "../toolchain";
import { inspectHdr, type HdrFacts } from "./inspect";
import { hdrPipelineReady } from "./ready";

const ready = await hdrPipelineReady();
const workspace = await mkdtemp(path.join(tmpdir(), "postkit-hdr-pipeline-"));
let fixtures: Fixtures;
const METADATA_ITEMS = new Set(["Exif", "mime"]);

beforeAll(async () => {
	if (ready) fixtures = await generateFixtures(path.join(workspace, "in"));
}, 60_000);

afterAll(() => rm(workspace, { recursive: true, force: true }));

const run = async (source: string, name: string) => {
	const staged = path.join(workspace, `${name}${path.extname(source)}`);
	await copyFile(source, staged);
	const result = await ingest(
		staged,
		path.join(workspace, "posts", name),
		undefined,
		path.join(workspace, "originals"),
	);
	return { result, facts: await Promise.all(result.outputs.map(inspectHdr)) };
};

const expectHdr = (facts: HdrFacts, aspect: number) => {
	expect(facts.alternateHeadroom).toBeGreaterThan(0);
	expect(facts.detected).toBe(true);
	expect(facts.imageIoHeadroom).toBeGreaterThan(1);
	expect(facts.metadataTags).toEqual([]);
	expect(facts.itemTypes.filter((type) => METADATA_ITEMS.has(type))).toEqual(
		[],
	);
	expect(facts.transformedItems).toEqual([]);
	expect(Math.abs(facts.width / facts.height - aspect)).toBeLessThan(
		0.01 * aspect,
	);
	expect(facts.gainMapBytes).toBeGreaterThan(0);
	expect(facts.gainMapBytes!).toBeLessThan(facts.baseBytes!);
	expect(facts.gainMapBytes! / facts.bytes).toBeLessThanOrEqual(0.4);
};

describe.skipIf(!ready)("[integration] HDR pipeline", () => {
	for (const [key, name] of [
		["ultraHdr", "ultra-hdr-jpeg"],
		["appleHeic", "apple-heic"],
	] as const)
		test(`${name} becomes three gain-map AVIFs`, async () => {
			const { result, facts } = await run(fixtures[key], name);
			expect(result.plan.kind).toBe("hdr");
			expect(result.headroom).toBeGreaterThan(1);
			expect(Math.log2(result.headroom!)).toBeCloseTo(
				facts[0].alternateHeadroom!,
				4,
			);
			const names = result.outputs.map((output) => path.basename(output));
			const stem = path.basename(names[0], ".avif");
			expect(names).toEqual([
				`${stem}.avif`,
				`${stem}-680w.avif`,
				`${stem}-1360w.avif`,
			]);
			expect(facts.map((fact) => fact.width)).toEqual([1600, 680, 1360]);
			for (const fact of facts) expectHdr(fact, 4 / 3);
			const jobs = await combineSupportsJobs();
			const combines =
				result.plan.kind === "hdr"
					? result.plan.jobs.map(([, combine]) => combine)
					: [];
			expect(combines.map((command) => command.includes("--jobs"))).toEqual([
				jobs,
				jobs,
				jobs,
			]);
		}, 60_000);

	test("two simultaneous uploads of the same file both keep their outputs", async () => {
		const [first, second] = await Promise.all(
			["first", "second"].map(async (name) => {
				const staged = path.join(workspace, `same-${name}.jpg`);
				await copyFile(fixtures.ultraHdr, staged);
				return ingest(
					staged,
					path.join(workspace, "posts", "same"),
					undefined,
					path.join(workspace, "originals"),
				);
			}),
		);
		expect(second.outputs).toEqual(first.outputs);
		for (const output of first.outputs)
			expect(await Bun.file(output).exists()).toBe(true);
	}, 60_000);

	test("an orientation-6 JPEG is baked upright without irot", async () => {
		const { facts } = await run(fixtures.rotated, "rotated");
		expect(facts.map((fact) => [fact.width, fact.height])).toEqual([
			[1200, 1600],
			[680, 907],
		]);
		for (const fact of facts) {
			expectHdr(fact, 3 / 4);
			expect(fact.brightest.x).toBeCloseTo(0.65, 1);
			expect(fact.brightest.y).toBeCloseTo(0.7, 1);
		}
	}, 60_000);

	test("a JPEG with MPF but no gain map keeps the single still output", async () => {
		const { result, facts } = await run(fixtures.mpfJpeg, "mpf");
		expect(result.plan.kind).toBe("still");
		expect(facts).toHaveLength(1);
		expect(facts[0].detected).toBe(false);
	}, 60_000);
});
