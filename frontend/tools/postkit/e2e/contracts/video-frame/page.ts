import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { frontendRoot } from "../../helpers/paths";
import { containedBox, frameCodeOf } from "../../helpers/frame-clip";
import type { Uploaded } from "../video-poster/page";

export const PICKER = "[data-frame-picker]";
export const CLIPS = {
	sdr: "4b26409f7f764c32",
	pq: "a6985ac3289a0f48",
} as const;

export const picker = (page: Page) =>
	page.getByRole("dialog", { name: "Choose poster frame" });

export const posterRow = (panel: Locator) =>
	panel.locator('[role=group][aria-labelledby="postkit-field-poster-label"]');

export const chooseButton = (panel: Locator) =>
	posterRow(panel).getByRole("button", { name: "Choose frame…" });

export const readout = (page: Page) =>
	picker(page).locator("[data-frame-readout]");

export const openPicker = async (page: Page, panel: Locator) => {
	const button = chooseButton(panel);
	await button.scrollIntoViewIfNeeded();
	await button.click();
	const dialog = picker(page);
	await expect(dialog).toBeVisible();
	await expect(
		dialog.getByRole("slider", { name: "Frame" }),
		"focus starts on the frame slider",
	).toBeFocused();
	await expect
		.poll(() =>
			dialog
				.locator("video")
				.evaluate((video: HTMLVideoElement) => video.readyState),
		)
		.toBeGreaterThanOrEqual(2);
	return dialog;
};

export const shownCode = async (video: Locator) => {
	const size = await video.evaluate((element: HTMLVideoElement) => ({
		width: element.clientWidth,
		height: element.clientHeight,
		videoWidth: element.videoWidth || 640,
		videoHeight: element.videoHeight || 360,
	}));
	const shot = await video.screenshot();
	const { width = 0 } = await sharp(shot).metadata();
	const ratio = width / size.width;
	const box = containedBox(
		{ x: 0, y: 0, width: size.width * ratio, height: size.height * ratio },
		size.videoWidth,
		size.videoHeight,
	);
	return (await frameCodeOf(shot, box)).frame;
};

export const stepTo = async (
	page: Page,
	keys: string[],
	frame: number,
	text: string,
) => {
	for (const key of keys) await page.keyboard.press(key);
	await expect(readout(page)).toHaveText(text);
	const video = picker(page).locator("video");
	await expect
		.poll(() => shownCode(video), {
			message: `the picker shows frame ${frame}`,
			timeout: 15_000,
		})
		.toBe(frame);
};

export const answered = (page: Page) =>
	page.waitForResponse(
		(answer) =>
			answer.request().method() === "POST" &&
			new URL(answer.url()).pathname === "/_editor/poster",
		{ timeout: 300_000 },
	);

export const chosen = async (response: ReturnType<typeof answered>) => {
	const body = (await (await response).json()) as UploadResponse;
	expect(body, JSON.stringify(body)).toMatchObject({ status: "ok" });
	if (body.status !== "ok") throw new Error(body.message);
	return body;
};

export const posterCode = async (file: string) =>
	(await frameCodeOf(await readFile(file))).frame;

export const canonical = (
	disk: string,
	hash: string,
	upload: Uploaded,
	picked: string,
) => {
	const base = `video${hash.slice(0, 7)}`;
	const names = new Map(
		[...upload.identifiers, picked].map((name, index) => [
			name,
			[base, `${base}2`, `${base}Poster`, `${base}Poster2`][index],
		]),
	);
	const word = new RegExp(
		`(?<![\\w$])(${[...names.keys()].join("|")})(?![\\w$])`,
		"g",
	);
	return disk.replace(word, (name) => names.get(name) ?? name);
};

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
	canonicalize: (disk: string) => string,
) => {
	await waitForSaved(page);
	const file = path.join(CONTRACTS_EXPECTED, `video-frame.${name}.mdx`);
	const expected = existsSync(file) ? await readFile(file, "utf8") : null;
	const actual = async () => canonicalize(await readDisk());
	await expect
		.poll(actual, { message: `disk equals video-frame.${name}.mdx` })
		.toBe(expected)
		.catch(async (error: unknown) => {
			const draft = path.join(frontendRoot, "test-results/video-frame");
			await mkdir(draft, { recursive: true });
			await writeFile(path.join(draft, `${name}.mdx`), await actual());
			throw error;
		});
};

export const closePanels = async (page: Page) => {
	for (let step = 0; step < 3; step += 1)
		if (await page.locator("[data-postkit-inspector]").count()) {
			await page.keyboard.press("Escape");
			await settleFrames(page);
		}
	await page.evaluate(() => window.__postkit!.view.focus());
};
