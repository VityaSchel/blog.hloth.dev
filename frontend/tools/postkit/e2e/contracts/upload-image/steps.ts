import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { dropTransfer } from "../../helpers/media";
import { realPostFixture } from "../../helpers/paths";
import { resetPost } from "../../helpers/content-sync";
import { cardSamples, recordCard } from "../../helpers/upload-real";
import { figures, toasts } from "../upload-progress/page";
import {
	ANCHOR,
	anchor,
	answer,
	card,
	diskBecomes,
	dropNamed,
	mediaOf,
} from "../upload-multi/page";

const SOURCE = path.join(realPostFixture, "banner.avif");
const UPLOADED = "landscape.avif";
const IMPORT = /import (\w+) from "\.\/([\w.-]+\.avif)";/;

const slotBefore = (page: Page) =>
	anchor(page).evaluate((paragraph) => {
		let previous = paragraph.previousElementSibling;
		while (previous && !previous.matches("[data-upload-slot], figure"))
			previous = previous.previousElementSibling;
		return previous?.matches("[data-upload-slot]")
			? "card"
			: previous
				? "figure"
				: "none";
	});

export const anchorDeleted = async (context: ContractContext) => {
	const { page, readDisk, before, caretAt } = context;
	const media = await mediaOf(page);
	await dropNamed(page, anchor(page), ["photo.png"], "top");
	const region = card(page, "photo.png");
	await expect(region).toBeVisible();
	expect(await slotBefore(page), "the card sits above the anchor").toBe("card");
	await caretAt(ANCHOR);
	await page.keyboard.press("Escape");
	await settleFrames(page);
	await page.keyboard.press("Backspace");
	await expect(anchor(page)).toHaveCount(0);
	await expect(region, "the card keeps uploading").toBeVisible();
	await expect(region).not.toHaveAttribute(
		"data-upload-phase",
		/failed|cancel/,
	);
	await diskBecomes(
		page,
		readDisk,
		before.replace(`${ANCHOR}\n\n`, ""),
		"the anchor paragraph is deleted",
	);
	await press(page, "history.undo");
	await diskBecomes(
		page,
		readDisk,
		before,
		"⌘Z restores the paragraph exactly",
	);
	await expect(region, "the card comes back with the paragraph").toBeVisible();
	expect(await slotBefore(page), "the card is above the anchor again").toBe(
		"card",
	);
	expect(media.deleted, "nothing was canceled").toEqual([]);
	await answer(page);
	await expect(figures(page)).toHaveCount(1);
	expect(await slotBefore(page), "the image lands above the anchor").toBe(
		"figure",
	);
	await diskBecomes(
		page,
		readDisk,
		before.replace(ANCHOR, `<Image src={photo} alt="" />\n\n${ANCHOR}`),
		"the image lands where the card was",
	);
	await expect(toasts(page)).toHaveCount(0);
};

export const droppedSelected = async ({ page }: ContractContext) => {
	await mediaOf(page);
	await dropNamed(page, anchor(page), ["photo.png"]);
	await expect(card(page, "photo.png")).toBeVisible();
	await answer(page);
	await expect(figures(page)).toHaveCount(1);
	await expect
		.poll(() =>
			page.evaluate(() => {
				const { selection } = window.__postkit!.view.state;
				return "node" in selection
					? (selection.node as { attrs: { name: string } }).attrs.name
					: selection.constructor.name;
			}),
		)
		.toBe("Image");
	await expect(
		page.getByRole("dialog", { name: /settings/i }),
		"settings stay closed",
	).toHaveCount(0);
};

const importOf = async (readDisk: () => Promise<string>) => {
	const match = IMPORT.exec(await readDisk());
	return match ? match[2] : null;
};

export const realAvif = async ({
	page,
	readDisk,
	directory,
	before,
}: ContractContext) => {
	await recordCard(page, UPLOADED);
	await dropTransfer(page, anchor(page), SOURCE, UPLOADED);
	await expect(card(page, UPLOADED)).toBeVisible();
	await expect(figures(page)).toHaveCount(1, { timeout: 180_000 });
	const statuses = (await cardSamples(page)).map((sample) => sample.status);
	expect(
		statuses.some((status) => status.startsWith("Converting to AVIF")),
		statuses.join(" | "),
	).toBe(true);
	const reading = statuses.findIndex((status) => status === "Reading the file");
	const converting = statuses.findIndex((status) =>
		status.startsWith("Converting to AVIF"),
	);
	if (reading >= 0) expect(reading).toBeLessThan(converting);
	await waitForSaved(page);
	await expect
		.poll(() => importOf(readDisk), { timeout: 15_000 })
		.not.toBeNull();
	const stored = (await importOf(readDisk))!;
	expect(stored, "the stored file has a hashed name").not.toContain(
		"landscape",
	);
	const file = path.join(directory, stored);
	expect(existsSync(file)).toBe(true);
	expect((await readFile(file)).equals(await readFile(SOURCE))).toBe(false);
	const inserted = await readDisk();
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await expect(figures(page)).toHaveCount(0);
	await diskBecomes(page, readDisk, before, "one ⌘Z removes the image");
	await expect
		.poll(() => existsSync(file), { message: "the file goes to the trash" })
		.toBe(false);
	await press(page, "history.redo");
	await diskBecomes(page, readDisk, inserted, "⇧⌘Z brings the bytes back");
	await expect
		.poll(() => existsSync(file), { message: "and the file" })
		.toBe(true);
};

export const restartKeepsSaving = async ({
	page,
	readDisk,
	directory,
	caretAt,
}: ContractContext) => {
	await mediaOf(page);
	await dropNamed(page, anchor(page), ["photo.png"]);
	await answer(page);
	await expect(figures(page)).toHaveCount(1);
	await waitForSaved(page);
	await expect.poll(readDisk).toContain("<Image src={photo}");
	await resetPost(`drafts/${path.basename(directory)}`);
	await caretAt(ANCHOR);
	await page.keyboard.type(" After restart.");
	await expect
		.poll(readDisk, { message: "the typing saves after the restart" })
		.toContain("After restart.");
	await expect(
		page.getByRole("dialog", { name: "File changed on disk" }),
	).toHaveCount(0);
	await expect(page.getByText("Changed elsewhere")).toHaveCount(0);
};
