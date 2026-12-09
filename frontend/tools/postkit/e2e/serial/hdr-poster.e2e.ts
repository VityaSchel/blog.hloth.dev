import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { releaseEditor, waitForSaved } from "../helpers/editor";
import { sha256 } from "../helpers/hdr";
import { holdMediaQueue } from "../helpers/media-lock";
import { inspectHdrFiles, removeFiles } from "../helpers/media";
import {
	openRealPost,
	readRealPost,
	realDirectory,
	writeRealPost,
} from "../helpers/real-post";
import {
	baseMean,
	buildHdrClip,
	pickVideo,
	posterDecodes,
	posterTags,
	shownMean,
	withPoster,
} from "../helpers/hdr-poster";

holdMediaQueue();
test.describe.configure({ timeout: 240_000 });
test.use({
	launchOptions: {
		firefoxUserPrefs: {
			"dom.events.testing.asyncClipboard": true,
			"gfx.color_management.mode": 2,
		},
	},
});

let clip = "";
let created: string[] = [];

test.beforeAll(async () => {
	test.setTimeout(60_000);
	clip = await buildHdrClip();
});

test.beforeEach(async ({ page }) => {
	created = [];
	await page.setViewportSize({ width: 720, height: 900 });
	await openRealPost(page);
});

test.afterEach(async ({ page }) => {
	await waitForSaved(page).catch(() => undefined);
	await releaseEditor(page);
	await writeRealPost();
	await removeFiles(realDirectory, created);
});

test("v · an HDR clip through /video gets a gain-map poster that Firefox shows unclipped", async ({
	page,
}) => {
	const result = await pickVideo(page, clip, "Xerum, quo qui aut");
	created = result.files;
	const [webm, , poster] = result.files;
	expect(poster).toBe(webm.replace(/\.webm$/, "-poster.avif"));
	const file = path.join(realDirectory, poster);
	const tags = await posterTags(file);
	expect(tags).toMatchObject({
		resolution: "640x360",
		depth: "8",
		cicp: "1/13/6",
		icc: "Absent",
		alternateTransfer: "SMPTE ST 2084, ITU BT.2100 PQ",
	});
	expect(tags.headroom).toBeGreaterThan(1);
	const [facts] = await inspectHdrFiles([file]);
	expect(facts.detected).toBe(true);
	expect(facts.itemTypes).toContain("tmap");
	expect(facts.metadataTags).toEqual([]);
	expect(facts.gainMapBytes).toBeGreaterThan(0);

	await waitForSaved(page);
	const source = withPoster(await readRealPost(), result.identifiers, poster);
	await releaseEditor(page);
	await writeRealPost(source);
	await openRealPost(page);
	const video = page.locator(
		`.postkit-content video[poster*="${path.basename(poster, ".avif")}"]`,
	);
	const block = page.locator('.postkit-content figure[data-component="Video"]');
	await expect(block).toHaveCount(1);
	await block.scrollIntoViewIfNeeded();
	await expect(video).toHaveCount(1, { timeout: 30_000 });
	await video.scrollIntoViewIfNeeded();
	expect(await posterDecodes(video)).toEqual([640, 360]);
	const served = await page.request.get(
		await video.evaluate((element: HTMLVideoElement) => element.poster),
	);
	expect(sha256(await served.body()), "served byte for byte").toBe(
		sha256(await readFile(file)),
	);
	await video.screenshot({
		path: test.info().outputPath("hdr-poster-firefox.png"),
	});
	const expected = await baseMean(file);
	await expect
		.poll(async () => {
			const shown = await shownMean(video);
			return Math.max(
				...shown.map((value, channel) => Math.abs(value - expected[channel])),
			);
		})
		.toBeLessThanOrEqual(4);
});
