import { existsSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { armChooser } from "../../helpers/file-chooser";
import { realPostFixture } from "../../helpers/paths";
import { PNG } from "../upload-progress/page";
import { answer, mediaOf, pngs } from "../upload-multi/page";
import { typeKeys } from "../slash/page";
import {
	ANCHOR,
	closePanel,
	expectDisk,
	glyph,
	openGlyphSettings,
	openVariant,
	selectedType,
	undoTo,
} from "./page";

const reference = (name: string) => path.join(realPostFixture, name);

export const replacedByUpload = async (context: ContractContext) => {
	const { page, readDisk, directory } = context;
	const source = await openVariant(context);
	await mediaOf(page);
	const dialog = await openGlyphSettings(page);
	const { picked } = await armChooser(page);
	await dialog.getByRole("button", { name: "Replace" }).click();
	await (await picked).setFiles(pngs(["smile.png"]));
	await copyFile(reference("banner.avif"), path.join(directory, "smile.avif"));
	await answer(page);
	await expectDisk(page, readDisk, "replaced");
	await expect(glyph(page)).toHaveAttribute(
		"data-inline-image",
		"./smile.avif",
	);
	await closePanel(page);
	await undoTo(context, source, "⌘Z puts the old picture back");
};

export const realReplace = async (context: ContractContext) => {
	const { page, readDisk, directory } = context;
	const source = await openVariant(context);
	const dialog = await openGlyphSettings(page);
	const { picked } = await armChooser(page);
	await dialog.getByRole("button", { name: "Replace" }).click();
	await (await picked).setFiles(PNG);
	const line = /its okey !\[\]\(\.\/([\w-]+\.avif)\), quiet/;
	await waitForSaved(page);
	await expect
		.poll(async () => line.exec(await readDisk())?.[1] ?? null, {
			timeout: 60_000,
			message: "the PNG lands as an AVIF next to the post",
		})
		.toMatch(/^(?!f0a77f269fae089b)[\w-]+\.avif$/);
	const file = line.exec(await readDisk())![1];
	expect(existsSync(path.join(directory, file)), `${file} is on disk`).toBe(
		true,
	);
	expect(
		(await readDisk()).replace(`./${file}`, "./f0a77f269fae089b.avif"),
		"only the URL changed",
	).toBe(source);
	await closePanel(page);
	await undoTo(context, source, "⌘Z restores the original picture");
};

export const insertedFromSlash = async (context: ContractContext) => {
	const { page, readDisk, directory, caretAt } = context;
	const source = await openVariant(context);
	await mediaOf(page);
	await caretAt(ANCHOR);
	await typeKeys(page, "/inline");
	const row = page.getByRole("option", { name: /Inline image/ });
	await expect(row).toHaveAttribute("aria-selected", "true");
	const { picked } = await armChooser(page);
	await page.keyboard.press("Enter");
	const chooser = await picked;
	expect(chooser.isMultiple(), "one picture at a time").toBe(false);
	await chooser.setFiles(pngs(["wink.png"]));
	await expect(
		page.locator(".postkit-inline-upload"),
		"a placeholder holds the place in the line",
	).toBeVisible();
	await copyFile(reference("banner.avif"), path.join(directory, "wink.avif"));
	await answer(page);
	await expectDisk(page, readDisk, "inserted");
	await expect(page.locator(".postkit-inline-upload")).toHaveCount(0);
	expect(await selectedType(page), "the new picture is selected").toBe(
		"inlineImage",
	);
	await settleFrames(page);
	await undoTo(context, source, "⌘Z removes the inserted picture");
};
