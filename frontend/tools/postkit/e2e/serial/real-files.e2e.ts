import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { ACCEPT } from "blog.hloth.dev-editor/src/media/client.ts";
import { waitForSaved } from "../helpers/editor";
import { avifFiles, inspectHdrFiles } from "../helpers/media";
import { holdMediaQueue } from "../helpers/media-lock";
import { resetRealPostMedia } from "../helpers/hdr-editor";
import {
	openRealPost,
	readRealPost,
	realDirectory,
} from "../helpers/real-post";
import { uploadCard } from "../helpers/upload";
import {
	AUTHOR_AVIF,
	AUTHOR_AVIF_SHA,
	AUTHOR_HEIC,
	TEXT_HEIC,
	buildInputs,
	cardText,
	digest,
	expectAdded,
	figureOf,
	inputPath,
	outputPath,
	pickThroughPalette,
	routeNote,
} from "../helpers/serial-uploads";

holdMediaQueue();
test.describe.configure({ timeout: 180_000 });

let before: string[] = [];
const created = async () =>
	(await avifFiles(realDirectory)).filter((name) => !before.includes(name));

test.beforeAll(async () => {
	test.setTimeout(60_000);
	await buildInputs();
	expect(await digest(inputPath(AUTHOR_AVIF))).toBe(AUTHOR_AVIF_SHA);
	expect((await readFile(inputPath(AUTHOR_HEIC))).byteLength).toBe(9870);
});

test.beforeEach(async ({ page }) => {
	before = await avifFiles(realDirectory);
	await page.setViewportSize({ width: 720, height: 900 });
	await openRealPost(page);
});

test.afterEach(async ({ page }) => {
	await waitForSaved(page).catch(() => undefined);
	await resetRealPostMedia(page, await created());
});

const ROUTE_NOTE = /^Re-encoded · [\d.]+ (KB|MB) → [\d.]+ (KB|MB)$/;

for (const name of [AUTHOR_AVIF, AUTHOR_HEIC])
	test(`r · ${name} through the palette's picker converts without an error`, async ({
		page,
	}) => {
		const { accept, response } = await pickThroughPalette(page, [
			inputPath(name),
		]);
		expect(accept).toEqual(new Set(ACCEPT.image.split(",")));
		await expect(uploadCard(page, name)).toBeVisible();
		const result = await expectAdded(page, name, response);
		const [stem] = result.files;
		expect(stem).toMatch(/^[0-9a-f]{16}\.avif$/);
		expect(await created()).toEqual([stem]);
		expect(await digest(outputPath(stem))).not.toBe(
			await digest(inputPath(name)),
		);
		const [facts] = await inspectHdrFiles([outputPath(stem)]);
		expect([facts.width, facts.height]).toEqual([256, 284]);
		expect(facts.metadataTags).toEqual([]);
		expect(facts.alternateHeadroom).toBeNull();
		const figure = figureOf(page, stem.replace(".avif", ""));
		await expect(figure).toBeVisible();
		await expect(figure.locator("img").first()).toHaveJSProperty(
			"complete",
			true,
		);
		expect(await routeNote(page, figure)).toMatch(ROUTE_NOTE);
		await waitForSaved(page);
		expect(await readRealPost()).toContain(`from "./${stem}";`);
	});

test("r · a text file renamed .heic fails with one plain cause inside the card", async ({
	page,
}) => {
	const { response } = await pickThroughPalette(page, [inputPath(TEXT_HEIC)]);
	const result = await response;
	expect(result).toMatchObject({ status: "error", retry: false });
	const card = uploadCard(page, TEXT_HEIC);
	await expect(card).toHaveAttribute("data-upload-phase", "failed");
	await card.scrollIntoViewIfNeeded();
	const text = await cardText(card);
	expect(text.title).toBe(`Couldn't read ${TEXT_HEIC}`);
	expect(text.cause).toBe(
		"This file couldn't be read. Its name ends in .heic, but it isn't a photo or a video.",
	);
	expect(text.cause.split(/(?<=\.)\s/)).toHaveLength(2);
	expect(text.outside).toEqual([]);
	expect(text.overflowing).toEqual([]);
	const log = result.status === "error" ? (result.detail ?? "") : "";
	expect(log).toMatch(/^postkit: rejected .*text\/plain/);
	expect(text.card).not.toContain("postkit:");
	expect(text.card).not.toContain("text/plain");
	await expect(card.getByRole("button", { name: "Retry" })).toHaveCount(0);
	await card.getByRole("button", { name: "Details" }).click();
	const details = page.locator("[data-postkit-error-details]");
	await expect(details).toBeVisible();
	await expect(details).toContainText(`Couldn't read ${TEXT_HEIC}`);
	await expect(details).toContainText("text/plain");
	await page.keyboard.press("Escape");
	await expect(details).toHaveCount(0);
	expect(await created()).toEqual([]);
	await card.getByRole("button", { name: `Dismiss ${TEXT_HEIC}` }).click();
	await expect(card).toHaveCount(0);
});
