import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { fixtureDirectory } from "../helpers/server";
import { waitForDisk } from "../helpers/disk";
import {
	buildSamples,
	figures,
	mediaResponse,
	samplePath,
	uploadCard,
	uploadVia,
} from "../helpers/upload";
import { SAMPLE_FOLDER } from "../../media/fixtures/upload-samples";
import { decodesInEditor, servedOnPage } from "../helpers/upload-served";
import { dimensionsOf, fidelity } from "../helpers/upload-fidelity";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

test.describe.configure({ timeout: 240_000 });
test.skip(!existsSync(SAMPLE_FOLDER), `needs ${SAMPLE_FOLDER}`);

const ORIGINALS = [
	{
		name: "full-size iPhone HDR original",
		fileName: "source-hdr.jpg",
		hdr: true,
		files: 3,
	},
	{
		name: "full-size Samsung original",
		fileName: "source-sdr.jpeg",
		hdr: false,
		files: 1,
	},
];

test.beforeAll(async () => {
	test.setTimeout(120_000);
	await buildSamples();
});

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

for (const original of ORIGINALS)
	test(`${original.name} keeps its size, orientation and color`, async ({
		page,
	}) => {
		const file = samplePath(original.fileName);
		const before = await figures(page).count();
		const response = mediaResponse(page);
		await uploadVia(page, "palette", file);
		await expect(uploadCard(page, original.fileName)).toBeVisible();
		const result = await response;
		if (result.status !== "ok") throw new Error(result.message);
		expect(result.files).toHaveLength(original.files);
		if (original.hdr) expect(result.hdr?.headroom).toBeGreaterThan(1);
		else expect(result.hdr).toBeUndefined();
		await expect(figures(page)).toHaveCount(before + 1);
		const onDisk = path.join(fixtureDirectory, result.files[0]);
		const [input, output] = await Promise.all([file, onDisk].map(dimensionsOf));
		expect(Math.max(output.width, output.height)).toBe(
			Math.max(input.width, input.height),
		);
		const match = await fidelity(file, onDisk);
		expect(match.straight, JSON.stringify(match)).toBeLessThan(0.03);
		expect(match.straight).toBeLessThan(match.flipped / 4);
		await waitForSaved(page);
		await waitForDisk(
			(source) => source.includes(`./${result.files[0]}"`),
			15_000,
		);
		await decodesInEditor(page, result.files[0]);
		await servedOnPage(page, result.files[0], original.hdr);
	});
