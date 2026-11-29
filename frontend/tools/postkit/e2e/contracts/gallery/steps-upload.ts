import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { choose, openFromGrip, palette } from "../insert-palette/page";
import {
	ACCEPT_TOKENS,
	answerAll,
	dropNamed,
	expectBatchLabel,
	expectPicker,
	mediaOf,
	PICKED,
	pickerFrom,
	pngs,
} from "../upload-multi/page";
import {
	BEFORE,
	expectDisk,
	expectRestored,
	focusEditor,
	GALLERY,
	grid,
	items,
	selectionType,
} from "./page";

const pick = async ({ page }: ContractContext, names: string[]) => {
	await mediaOf(page);
	const picker = await pickerFrom(page, async () => {
		await openFromGrip(page, BEFORE);
		await choose(page, "Gallery");
	});
	await expectPicker(picker, ACCEPT_TOKENS.media);
	await picker.setFiles(pngs(names));
};

const undoRedo = async (
	{ page, readDisk, before }: ContractContext,
	name: string,
) => {
	await expectDisk(page, readDisk, name);
	await focusEditor(page);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before, "one ⌘Z removes the gallery");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, name);
};

export const insertSeveral = async (context: ContractContext) => {
	const { page } = context;
	await pick(context, PICKED);
	await expectBatchLabel(page, "3 files · they'll form a gallery");
	await answerAll(page, PICKED.length);
	await expect(page.locator(GALLERY)).toHaveCount(2);
	await expect
		.poll(() => selectionType(page), { message: "the new gallery is selected" })
		.toBe("node:gallery");
	await undoRedo(context, "insert-3");
};

export const insertOne = async (context: ContractContext) => {
	const { page } = context;
	await pick(context, ["a.png"]);
	await answerAll(page, 1);
	await expect(page.locator(GALLERY)).toHaveCount(2);
	expect(await selectionType(page)).toBe("node:gallery");
	await undoRedo(context, "insert-1");
};

export const cancelInsertsNothing = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	const picker = await pickerFrom(page, async () => {
		await openFromGrip(page, BEFORE);
		await choose(page, "Gallery");
	});
	await picker.setFiles([]);
	await picker.element().dispatchEvent("cancel");
	await settleFrames(page);
	await expect(page.locator(GALLERY)).toHaveCount(1);
	expect(await readDisk()).toBe(before);
};

export const slashFindsGallery = async ({ page }: ContractContext) => {
	for (const [query, label] of [
		["gallery", "Gallery"],
		["grid", "Gallery"],
		["album", "Gallery"],
		["photos", "Gallery"],
		["slides", "Carousel"],
	]) {
		await openFromGrip(page, BEFORE);
		await page.keyboard.type(query);
		await expect(
			palette(page).getByRole("option").first(),
			`“${query}” ranks ${label} first`,
		).toHaveAccessibleName(new RegExp(`^${label}`));
		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expect(palette(page)).toBeHidden();
	}
};

export const dropAdds = async (context: ContractContext) => {
	const { page, readDisk, before } = context;
	await mediaOf(page);
	await dropNamed(page, items(page).nth(0), ["b.png", "a.png"], "top");
	const cards = grid(page).locator("[data-upload-slot]");
	await expect(cards, "one card per file while they upload").toHaveCount(2);
	await answerAll(page, 2);
	await expect(cards).toHaveCount(0);
	await expect(items(page)).toHaveCount(5);
	await expectDisk(page, readDisk, "drop-2");
	await focusEditor(page);
	await press(page, "history.undo");
	await expectRestored(page, readDisk, before, "one ⌘Z removes the batch");
	await press(page, "history.redo");
	await expectDisk(page, readDisk, "drop-2");
};

export const noCap = async ({ page }: ContractContext) => {
	await mediaOf(page);
	const names = Array.from({ length: 12 }, (_, index) => `n${index + 10}.png`);
	await dropNamed(page, items(page).nth(0), names, "top");
	await answerAll(page, names.length);
	await waitForSaved(page);
	await expect(items(page), "every file lands; there is no cap").toHaveCount(
		15,
	);
};
