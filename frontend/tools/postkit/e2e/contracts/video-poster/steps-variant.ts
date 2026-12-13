import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { armChooser } from "../../helpers/file-chooser";
import { buildSdrClip, pickVideo } from "../../helpers/hdr-poster";
import { inputsRoot } from "../../helpers/serial-uploads";
import { ANCHOR, shownVideo, videoSettings, type Uploaded } from "./page";

const run = promisify(execFile);

const buildHevcClip = async () => {
	const directory = path.join(inputsRoot, "hevc-row");
	await mkdir(directory, { recursive: true });
	const clip = path.join(directory, "hevc-row-clip.mp4");
	await run("ffmpeg", [
		...["-v", "error", "-y", "-f", "lavfi"],
		...["-i", "smptebars=s=640x360:d=1:r=10", "-c:v", "libx264"],
		...["-threads", "1", "-pix_fmt", "yuv420p"],
		...["-fflags", "+bitexact", "-flags:v", "+bitexact", clip],
	]);
	return clip;
};

const uploadInto = async (page: Page, prop: string, file: string) => {
	const dialog = page.getByRole("dialog", { name: "Video settings" });
	const row = dialog.locator(
		`[data-asset-field][aria-labelledby="postkit-field-${prop}-label"]`,
	);
	await row.scrollIntoViewIfNeeded();
	const { picked } = await armChooser(page);
	const response = page.waitForResponse(
		(answer) =>
			answer.request().method() === "POST" &&
			new URL(answer.url()).pathname === "/_editor/media",
		{ timeout: 300_000 },
	);
	await row.getByRole("button", { name: "Replace" }).click();
	await (await picked).setFiles(file);
	const result = (await (await response).json()) as UploadResponse;
	if (result.status !== "ok") throw new Error(JSON.stringify(result));
	await expect(row).toContainText(result.files[1], { timeout: 60_000 });
	return result;
};

const folderHas = (directory: string, first: Uploaded, second: Uploaded) =>
	[...first.files, ...second.files].map((file) =>
		existsSync(path.join(directory, file)),
	);

const expectFolder = async (
	page: Page,
	directory: string,
	uploads: [Uploaded, Uploaded],
	expected: boolean[],
	message: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(() => folderHas(directory, ...uploads), { message, timeout: 15_000 })
		.toEqual(expected);
};

export const hevcRowLeavesNoOrphans = async ({
	page,
	readDisk,
	directory,
}: ContractContext) => {
	test.setTimeout(600_000);
	const first = await pickVideo(page, await buildSdrClip(), ANCHOR);
	await waitForSaved(page);
	const dialog = await videoSettings(page, shownVideo(page, first));
	await expect(dialog).toBeVisible();
	const second = await uploadInto(page, "srcHvc1", await buildHevcClip());
	const uploads: [Uploaded, Uploaded] = [first, second];
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: "the HEVC row imports its -hvc1.mp4" })
		.toContain(`./${second.files[1]}"`);
	const imported = await readDisk();
	for (const file of [second.files[0], second.files[2], first.files[1]])
		expect(imported, `${file} is not imported`).not.toContain(file);
	await expectFolder(
		page,
		directory,
		uploads,
		[true, false, true, false, true, false],
		"only the imported files stay next to the post",
	);
	for (let step = 0; step < 3; step += 1)
		if (await page.locator("[data-postkit-inspector]").count()) {
			await page.keyboard.press("Escape");
			await settleFrames(page);
		}
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await expectFolder(
		page,
		directory,
		uploads,
		[true, true, true, false, false, false],
		"⌘Z puts the first HEVC back and trashes the second",
	);
	await press(page, "history.redo");
	await expectFolder(
		page,
		directory,
		uploads,
		[true, false, true, false, true, false],
		"⇧⌘Z swaps them again without the unused companions",
	);
};
