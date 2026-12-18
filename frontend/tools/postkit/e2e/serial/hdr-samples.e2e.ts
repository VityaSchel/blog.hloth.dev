import { expect, test } from "@playwright/test";
import { copyFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { waitForSaved } from "../helpers/editor";
import { avifFiles, inspectHdrFiles } from "../helpers/media";
import { holdMediaQueue } from "../helpers/media-lock";
import {
	expectAgreedHeadroom,
	resetRealPostMedia,
} from "../helpers/hdr-editor";
import { openRealPost, realDirectory } from "../helpers/real-post";
import {
	HDR_SAMPLES,
	buildInputs,
	digest,
	expectAdded,
	figureOf,
	inputPath,
	outputPath,
	pickThroughPalette,
	routeNote,
} from "../helpers/serial-uploads";

holdMediaQueue();
test.describe.configure({ mode: "serial", timeout: 420_000 });

const GAIN_MAP_AVIF = "gain-map-sample.avif";
const STOPS = 0.05;
const [SAMPLE] = HDR_SAMPLES;
let before: string[] = [];
let sourceStops = 0;

const created = async () =>
	(await avifFiles(realDirectory)).filter((name) => !before.includes(name));

test.beforeAll(async () => {
	test.setTimeout(60_000);
	await buildInputs();
});

test.beforeEach(async ({ page }) => {
	test.skip(!existsSync(inputPath(SAMPLE)), `needs ${SAMPLE} in the samples`);
	before = await avifFiles(realDirectory);
	await page.setViewportSize({ width: 720, height: 900 });
	await openRealPost(page);
});

test.afterEach(async ({ page }) => {
	await waitForSaved(page).catch(() => undefined);
	await resetRealPostMedia(page, await created());
});

const annotate = (description: unknown) =>
	test.info().annotations.push({
		type: "headroom",
		description: JSON.stringify(description),
	});

test(`h · the sample ${SAMPLE} uploads as HDR and the page carries its headroom`, async ({
	page,
}) => {
	const started = Date.now() - 1_000;
	const { response } = await pickThroughPalette(page, [inputPath(SAMPLE)]);
	const result = await expectAdded(page, SAMPLE, response);
	expect(result.hdr?.headroom).toBeGreaterThan(1);
	const [stem] = result.files;
	expect(result.files).toHaveLength(3);
	for (const file of result.files)
		expect((await stat(outputPath(file))).mtimeMs).toBeGreaterThan(started);
	expect(await created()).toEqual([...result.files].sort());
	const facts = await inspectHdrFiles(result.files.map(outputPath));
	for (const fact of facts) expect(fact.metadataTags).toEqual([]);
	const stops = facts[0].alternateHeadroom!;
	expect(stops).toBeGreaterThan(0);
	expect(Math.log2(result.hdr!.headroom)).toBeCloseTo(stops, 4);
	annotate(await expectAgreedHeadroom(page, stem, result.hdr!.headroom));
	await copyFile(outputPath(stem), inputPath(GAIN_MAP_AVIF));
	sourceStops = stops;
});

test("h · a gain-map AVIF is re-encoded and keeps its gain map within 0.05 stops", async ({
	page,
}) => {
	expect(sourceStops).toBeGreaterThan(0);
	const source = inputPath(GAIN_MAP_AVIF);
	const { response } = await pickThroughPalette(page, [source]);
	const result = await expectAdded(page, GAIN_MAP_AVIF, response);
	expect(result.hdr?.headroom).toBeGreaterThan(1);
	const [stem] = result.files;
	expect(await created()).toEqual([...result.files].sort());
	expect(await digest(outputPath(stem))).not.toBe(await digest(source));
	const facts = await inspectHdrFiles(result.files.map(outputPath));
	for (const fact of facts) {
		expect(fact.alternateHeadroom, fact.file).not.toBeNull();
		expect(
			Math.abs(fact.alternateHeadroom! - sourceStops),
			`${fact.file} ${fact.alternateHeadroom} vs ${sourceStops}`,
		).toBeLessThanOrEqual(STOPS);
		expect(fact.metadataTags).toEqual([]);
	}
	const agreed = await expectAgreedHeadroom(page, stem, result.hdr!.headroom);
	expect(Math.abs(agreed.served - sourceStops)).toBeLessThanOrEqual(STOPS);
	annotate({ sourceStops, ...agreed });
	expect(
		await routeNote(page, figureOf(page, stem.replace(".avif", ""))),
	).toMatch(/^Re-encoded · /);
});
