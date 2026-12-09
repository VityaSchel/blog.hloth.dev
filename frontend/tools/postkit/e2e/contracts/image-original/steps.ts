import { expect, test, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import {
	fileSha,
	inPost,
	pageLink,
	publishedPage,
	servedSha,
} from "./published";
import { openImageSettings } from "../image-blur/page";
import {
	expectedFile,
	expectSource,
	galleryVariant,
	openPicture,
	openVariant,
	originalSwitch,
	PICTURE,
	proveShipped,
	seedOriginals,
	shippedFile,
	STANDALONE,
	undo,
} from "./page";

const STEP_TIMEOUT = 240_000;

const note = (page: Page) => page.locator("#postkit-field-original-note");

const expectStripped = async (stored: string, file: string) => {
	const proof = await proveShipped(stored, file);
	expect(
		proof.storedPersonal.length,
		"the seeded upload has GPS and names",
	).toBeGreaterThan(5);
	expect(proof.personal, "no location or identity").toEqual([]);
	expect(proof.findings, "verify() finds nothing").toEqual([]);
	expect(proof.differences, "decoded pixels and gain map").toEqual([]);
	return proof.after;
};

const editorLink = async (page: Page, stem: string) => {
	const link = page.locator(
		`.postkit-content a.img-container[data-href*="${stem}-original"]`,
	);
	await expect(link.first()).toBeAttached({ timeout: 30_000 });
	return (await link.first().getAttribute("data-href"))!;
};

const expectServed = async (page: Page, stem: string, file: string) => {
	const sha = await fileSha(file);
	expect(await servedSha(page, await editorLink(page, stem))).toBe(sha);
	return sha;
};

export const standaloneRoundTrip = async (context: ContractContext) => {
	test.setTimeout(STEP_TIMEOUT);
	const { page, readDisk, directory, before } = context;
	const seeded = await seedOriginals(directory);
	await openImageSettings(page);
	const toggle = originalSwitch(page);
	await expect(toggle).toHaveAttribute("aria-checked", "false");
	await expect(note(page)).toContainText("Links the uploaded JPEG · 320 × 240");
	await toggle.click();
	const on = await expectedFile("standalone");
	await expectSource(
		page,
		readDisk,
		on,
		"disk equals image-original.standalone",
	);
	const file = shippedFile(directory, STANDALONE);
	expect(inPost(file), "the stripped copy lands next to the post").toBe(true);
	const report = await expectStripped(seeded.standalone, file);
	expect(report.isoGainMap, "the Ultra HDR gain map survives").toBeTruthy();
	await expect(toggle).toHaveAttribute("aria-checked", "true");
	await expect(
		toggle,
		"focus stays on the switch while it copies",
	).toBeFocused();
	await expect(note(page)).toContainText("Opens JPEG · 320 × 240");
	const sha = await expectServed(page, STANDALONE.stem, file);
	const published = await pageLink(
		page,
		await publishedPage(on, directory, STANDALONE.stem),
		STANDALONE.stem,
	);
	expect(published).toMatchObject({ type: "image/jpeg", count: 1, sha });
	await toggle.click();
	await expectSource(page, readDisk, before, "off restores the bytes");
	await expect
		.poll(() => inPost(file), { message: "the copy leaves for the trash" })
		.toBe(false);
	await undo(context);
	await expectSource(page, readDisk, on, "⌘Z brings the original back");
	await expect.poll(() => inPost(file), { message: "and its file" }).toBe(true);
	expect(await fileSha(file)).toBe(sha);
};

export const galleryPicture = async (context: ContractContext) => {
	test.setTimeout(STEP_TIMEOUT);
	const { page, readDisk, directory, before } = context;
	const seeded = await seedOriginals(directory);
	const variant = galleryVariant(before);
	await openVariant(context, variant);
	await openPicture(page, 1);
	const toggle = originalSwitch(page);
	await expect(note(page)).toContainText("Links the uploaded HEIC · 240 × 320");
	await expect(note(page)).toContainText("Most browsers download this format.");
	await toggle.click();
	const on = await expectedFile("gallery");
	await expectSource(page, readDisk, on, "disk equals image-original.gallery");
	const file = shippedFile(directory, PICTURE);
	await expectStripped(seeded.picture, file);
	const sha = await expectServed(page, PICTURE.stem, file);
	const published = await pageLink(
		page,
		await publishedPage(on, directory, PICTURE.stem),
		PICTURE.stem,
	);
	expect(published).toMatchObject({ type: "image/heic", count: 1, sha });
	await toggle.click();
	await expectSource(page, readDisk, variant, "off restores the bytes");
	await expect.poll(() => inPost(file)).toBe(false);
	await undo(context);
	await expectSource(page, readDisk, on, "⌘Z brings the original back");
	await expect.poll(() => inPost(file)).toBe(true);
};
