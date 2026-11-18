import { expect, test, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Fixtures } from "../../media/fixtures/generate";
import { waitForSaved } from "../helpers/editor";
import {
	avifFiles,
	dropMedia,
	expectHdrFacts,
	generateHdrFixtures,
	inspectHdrFiles,
	pasteMedia,
	type HdrMediaResult,
} from "../helpers/media";
import {
	readRealPost,
	realDirectory,
	openRealPost,
} from "../helpers/real-post";
import { frontendRoot } from "../helpers/paths";
import { undoInsideSaveWindow } from "../helpers/quick-undo";
import { resetRealPostMedia } from "../helpers/hdr-editor";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

type Mode = "drop" | "paste";

const HDR_WIDTHS = [1600, 680, 1360];

const CASES: [string, Mode, keyof Fixtures, number[], number][] = [
	[
		"h1 · dropping an Ultra HDR JPEG writes three verified gain-map AVIFs",
		"drop",
		"ultraHdr",
		HDR_WIDTHS,
		4 / 3,
	],
	[
		"h2 · pasting an Apple gain-map HEIC writes three verified gain-map AVIFs",
		"paste",
		"appleHeic",
		HDR_WIDTHS,
		4 / 3,
	],
	[
		"h3 · dropping an orientation-6 HDR JPEG writes upright AVIFs without irot",
		"drop",
		"rotated",
		[1200, 680],
		3 / 4,
	],
	[
		"h4 · pasting an Ultra HDR JPEG writes three verified gain-map AVIFs",
		"paste",
		"ultraHdr",
		HDR_WIDTHS,
		4 / 3,
	],
	[
		"h5 · dropping an Apple gain-map HEIC writes three verified gain-map AVIFs",
		"drop",
		"appleHeic",
		HDR_WIDTHS,
		4 / 3,
	],
];

const FAVICON = path.join(frontendRoot, "public/favicon-96x96.png");

const QUICK_UNDO: [string, Mode, keyof Fixtures | "favicon"][] = [
	[
		"h6 · undo inside the save window removes a dropped JPEG's three AVIFs",
		"drop",
		"ultraHdr",
	],
	[
		"h7 · undo inside the save window removes a pasted HEIC's three AVIFs",
		"paste",
		"appleHeic",
	],
	[
		"h8 · undo inside the save window removes a dropped PNG's AVIF",
		"drop",
		"favicon",
	],
];

let workspace: string;
let fixtures: Fixtures;
let before: string[] = [];

const created = async () =>
	(await avifFiles(realDirectory)).filter((name) => !before.includes(name));

const expectHdrFiles = async (
	page: Page,
	result: HdrMediaResult,
	widths: number[],
	aspect: number,
) => {
	expect(result.status).toBe("ok");
	const stem = path.basename(result.files[0], ".avif");
	expect(result.files).toEqual([
		`${stem}.avif`,
		...widths.slice(1).map((width) => `${stem}-${width}w.avif`),
	]);
	expect(result.hdr?.headroom).toBeGreaterThan(1);
	expect(await created()).toEqual([...result.files].sort());
	const facts = await inspectHdrFiles(
		result.files.map((file) => path.join(realDirectory, file)),
	);
	expectHdrFacts(facts, widths, aspect);
	await expect(
		page.locator('.postkit-content figure[data-component="Image"]'),
	).not.toHaveCount(0);
	await waitForSaved(page);
	expect(await readRealPost()).toContain(`from "./${stem}.avif";`);
};

test.describe("real post · HDR uploads", () => {
	test.beforeAll(async () => {
		workspace = await mkdtemp(path.join(tmpdir(), "postkit-hdr-e2e-"));
		fixtures = await generateHdrFixtures(workspace);
	});

	test.afterAll(() => rm(workspace, { recursive: true, force: true }));

	test.beforeEach(async ({ page }) => {
		before = await avifFiles(realDirectory);
		await openRealPost(page);
	});

	test.afterEach(async ({ page }) => {
		await waitForSaved(page).catch(() => undefined);
		await resetRealPostMedia(page, await created());
	});

	for (const [title, mode, fixture, widths, aspect] of CASES)
		test(title, async ({ page }) => {
			const target = page.locator(".postkit-content p").first();
			await target.scrollIntoViewIfNeeded();
			if (mode === "paste") await target.click();
			const file = fixtures[fixture];
			await expectHdrFiles(
				page,
				mode === "drop"
					? await dropMedia(page, target, file)
					: await pasteMedia(page, file),
				widths,
				aspect,
			);
		});

	for (const [title, mode, fixture] of QUICK_UNDO)
		test(title, async ({ page }) => {
			const file = fixture === "favicon" ? FAVICON : fixtures[fixture];
			const response = await undoInsideSaveWindow(page, file, mode);
			expect(response.files).toHaveLength(fixture === "favicon" ? 1 : 3);
			expect(await created()).toEqual([]);
		});
});
