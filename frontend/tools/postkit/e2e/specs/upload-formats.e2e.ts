import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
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
	ENTRY_POINTS,
	figures,
	mediaResponse,
	toastText,
	uploadCard,
	buildSamples,
	samplePath,
	uploadVia,
} from "../helpers/upload";
import {
	SAMPLE_FOLDER,
	UPLOAD_SAMPLES,
} from "../../media/fixtures/upload-samples";
import { existsSync } from "node:fs";
import { decodesInEditor, servedOnPage } from "../helpers/upload-served";
import { dimensionsOf, fidelity, sizeOf } from "../helpers/upload-fidelity";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

test.describe.configure({ timeout: 180_000 });
test.skip(!existsSync(SAMPLE_FOLDER), `needs ${SAMPLE_FOLDER}`);

test.beforeAll(async () => {
	test.setTimeout(120_000);
	await buildSamples();
});

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const bytes = (file: string) =>
	readFile(file).then((data) => data.toString("base64"));

for (const entry of ENTRY_POINTS)
	test.describe(`upload via ${entry}`, () => {
		for (const sample of UPLOAD_SAMPLES)
			test(`${sample.name} (${sample.fileName})`, async ({ page }) => {
				const file = samplePath(sample.fileName);
				const before = await figures(page).count();
				const response = mediaResponse(page);
				await uploadVia(page, entry, file);
				const card = uploadCard(page, sample.fileName);
				await expect(card).toBeVisible();
				const result = await response;
				if (sample.expect === "reject") {
					expect(result.status).toBe("error");
					await expect(card).toHaveAttribute("data-upload-phase", "failed");
					await expect(card).toContainText("Animated images aren't supported");
					await expect(card.getByRole("button", { name: "Retry" })).toHaveCount(
						0,
					);
					await expect(toastText(page)).toContainText("Couldn't add the image");
					await expect(figures(page)).toHaveCount(before);
					return;
				}
				if (result.status !== "ok") throw new Error(result.message);
				await expect(card).toHaveCount(0);
				const [primary] = result.files;
				const onDisk = path.join(fixtureDirectory, primary);
				expect(result.files).toHaveLength(sample.files ?? 1);
				if (sample.expect === "hdr")
					expect(result.hdr?.headroom).toBeGreaterThan(1);
				else expect(result.hdr).toBeUndefined();
				if (sample.avif) {
					expect(await bytes(onDisk)).not.toBe(await bytes(file));
					expect(await sizeOf(onDisk)).toBeLessThan(await sizeOf(file));
					const [input, output] = await Promise.all(
						[file, onDisk].map(dimensionsOf),
					);
					expect(output.width * output.height).toBeLessThanOrEqual(
						input.width * input.height,
					);
				}
				const match = await fidelity(file, onDisk);
				expect(match.straight, JSON.stringify(match)).toBeLessThan(0.03);
				expect(match.straight).toBeLessThan(match.flipped / 4);
				if (entry === "asset field") {
					await expect(figures(page)).toHaveCount(before);
					await expect(
						figures(page)
							.first()
							.locator(`[src*="${primary}"], [srcset*="${primary}"]`)
							.first(),
					).toBeAttached({ timeout: 30_000 });
				} else await expect(figures(page)).toHaveCount(before + 1);
				await waitForSaved(page);
				await waitForDisk((source) => source.includes(`./${primary}"`), 15_000);
				await decodesInEditor(page, primary);
				await servedOnPage(page, primary, sample.expect === "hdr");
			});
	});
