import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { waitForSaved } from "../../helpers/editor";
import { sha256 } from "../../helpers/hdr";
import {
	baseMean,
	expectPosterForm,
	shownMean,
} from "../../helpers/hdr-poster";
import { blockMenu } from "../video-forms/page";

export const ANCHOR = "Xerum, quo qui aut";
export const CLIPS = {
	sdr: { hash: "6e192cfca222de72", size: [640, 360] },
	pq: { hash: "7bbc69fc62a1eb42", size: [640, 360] },
} as const;
export type Clip = keyof typeof CLIPS;
export type Uploaded = Extract<UploadResponse, { status: "ok" }>;

export const canonicalOf = (disk: string, clip: Clip, result: Uploaded) => {
	const hash = path.basename(result.files[0], ".webm");
	const base = `video${CLIPS[clip].hash.slice(0, 7)}`;
	const names = new Map(
		result.identifiers.map((name, index) => [
			name,
			[base, `${base}2`, `${base}Poster`][index],
		]),
	);
	const word = new RegExp(
		`(?<![\\w$])(${[...names.keys()].join("|")})(?![\\w$])`,
		"g",
	);
	return disk
		.replace(word, (name) => names.get(name) ?? name)
		.replaceAll(hash, CLIPS[clip].hash);
};

export const expectUploadBytes = async (
	page: Page,
	readDisk: () => Promise<string>,
	clip: Clip,
	result: Uploaded,
) => {
	const hash = path.basename(result.files[0], ".webm");
	expect(result.files).toEqual([
		`${hash}.webm`,
		`${hash}-hvc1.mp4`,
		`${hash}-poster.avif`,
	]);
	await waitForSaved(page);
	expectPosterForm(await readDisk(), result.identifiers, result.files);
	const expected = await readFile(
		path.join(CONTRACTS_EXPECTED, `video-poster.${clip}.mdx`),
		"utf8",
	);
	await expect
		.poll(async () => canonicalOf(await readDisk(), clip, result), {
			message: `disk equals video-poster.${clip}.mdx`,
		})
		.toBe(expected);
};

export const shownVideo = (page: Page, result: Uploaded) =>
	page.locator(
		`.postkit-content figure[data-component="Video"] video[poster*="${path.basename(result.files[2], ".avif")}"]`,
	);

export const expectPosterShown = async (
	page: Page,
	clip: Clip,
	result: Uploaded,
	directory: string,
) => {
	const video = shownVideo(page, result);
	await expect(video).toHaveCount(1, { timeout: 30_000 });
	await video.scrollIntoViewIfNeeded();
	const state = await video.evaluate(async (element: HTMLVideoElement) => {
		const image = new Image();
		image.src = element.poster;
		await image.decode();
		return {
			preload: element.getAttribute("preload"),
			readyState: element.readyState,
			videoWidth: element.videoWidth,
			poster: [image.naturalWidth, image.naturalHeight],
			url: element.poster,
		};
	});
	expect(
		state,
		"the poster decodes and no video frame is loaded",
	).toMatchObject({
		preload: "none",
		readyState: 0,
		videoWidth: 0,
		poster: [...CLIPS[clip].size],
	});
	const file = path.join(directory, result.files[2]);
	const served = await page.request.get(state.url);
	expect(sha256(await served.body()), "served byte for byte").toBe(
		sha256(await readFile(file)),
	);
	const expected = await baseMean(file);
	await expect
		.poll(
			async () => {
				const shown = await shownMean(video);
				return Math.max(
					...shown.map((value, channel) => Math.abs(value - expected[channel])),
				);
			},
			{ message: "the shown pixels are the poster's" },
		)
		.toBeLessThanOrEqual(4);
	return video;
};

export const videoSettings = async (page: Page, video: Locator) => {
	const figure = page.locator(".postkit-content > figure", {
		has: page.locator(`video[poster="${await video.getAttribute("poster")}"]`),
	});
	const menu = await blockMenu(page, figure);
	await menu.getByRole("menuitem", { name: "Settings" }).click();
	const dialog = page.getByRole("dialog", { name: "Video settings" });
	await expect(dialog).toBeVisible();
	return dialog;
};
