import { existsSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { placeCaret, waitForRenders, waitForSaved } from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { realPostFixture } from "../../helpers/paths";
import {
	dropFiles,
	figures,
	imageSettings,
	mediaResponse,
	openImageSettings,
} from "../../helpers/upload";
import type { UndoRow } from "../run";
import { press } from "../keys";
import { armChooser } from "../../helpers/file-chooser";

const FIRST = path.join(realPostFixture, "f0a77f269fae089b.avif");
const SECOND = path.join(realPostFixture, "a47d9fb733594a52-680w.avif");
const directory = useFixture("uploads").directory;

const uploadedFile = async (response: ReturnType<typeof mediaResponse>) => {
	const result = await response;
	if (result.status !== "ok") throw new Error(result.message);
	return result.files[0];
};

const insertImage = async (page: Page, file: string) => {
	const response = mediaResponse(page);
	const gap = page.locator(".ProseMirror p", {
		hasText: "Paragraph after the anchor.",
	});
	await gap.scrollIntoViewIfNeeded();
	await dropFiles(page, gap, [file]);
	const stored = await uploadedFile(response);
	await expect(figures(page)).toHaveCount(1);
	await waitForSaved(page);
	await waitForRenders(page);
	return stored;
};

const onDisk = (file: string) => () => existsSync(path.join(directory, file));

const replaced: string[] = [];

export const rows: UndoRow[] = [
	{
		name: "asset field · replace drops the old file",
		fixture: "uploads",
		setup: async (page) => {
			replaced.splice(0, Infinity, await insertImage(page, FIRST));
		},
		remove: async (page) => {
			await openImageSettings(page, figures(page).first());
			const response = mediaResponse(page);
			const { picked: chooser } = await armChooser(page);
			await imageSettings(page)
				.getByRole("button", { name: "Replace" })
				.click();
			await (await chooser).setFiles(SECOND);
			const stored = await uploadedFile(response);
			expect(stored, "the replacement is a new file").not.toBe(replaced[0]);
			await expect
				.poll(onDisk(replaced[0]), { message: "the old file left the post" })
				.toBe(false);
			await page.keyboard.press("Escape");
		},
		get trashed() {
			return [...replaced];
		},
	},
	{
		name: "upload insert · undo then redo brings the bytes and the file back",
		fixture: "uploads",
		remove: async (page) => {
			const stored = await insertImage(page, FIRST);
			await placeCaret(
				page,
				page.locator(".ProseMirror p", { hasText: "Closing paragraph" }),
			);
			await press(page, "history.undo");
			await waitForSaved(page);
			await expect(figures(page)).toHaveCount(0);
			await expect
				.poll(onDisk(stored), { message: "undo sends the file to the trash" })
				.toBe(false);
			await press(page, "history.redo");
			await waitForSaved(page);
			await expect(figures(page)).toHaveCount(1);
			await expect
				.poll(onDisk(stored), { message: "redo brings the file back" })
				.toBe(true);
		},
	},
];
