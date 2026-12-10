import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { settleFrames } from "../../helpers/editor";
import { inspectHdrFiles } from "../../helpers/media";
import {
	buildHdrClip,
	buildSdrClip,
	pickVideo,
	posterTags,
} from "../../helpers/hdr-poster";
import { diskBecomes } from "../upload-multi/page";
import { blockMenu } from "../video-forms/page";
import { ANCHOR, expectPosterShown, expectUploadBytes } from "./page";

const UPLOAD_TIMEOUT = 300_000;

export const sdrUpload = async ({
	page,
	readDisk,
	directory,
	before,
}: ContractContext) => {
	test.setTimeout(UPLOAD_TIMEOUT);
	const result = await pickVideo(page, await buildSdrClip(), ANCHOR);
	await expectUploadBytes(page, readDisk, "sdr", result);
	const [plain] = await inspectHdrFiles([
		path.join(directory, result.files[2]),
	]);
	expect(plain, "an SDR clip keeps the plain poster").toMatchObject({
		detected: false,
		metadataTags: [],
	});
	const video = await expectPosterShown(page, "sdr", result, directory);
	const figure = page.locator(".postkit-content > figure", {
		has: page.locator(`video[poster="${await video.getAttribute("poster")}"]`),
	});
	const menu = await blockMenu(page, figure);
	await menu.getByRole("menuitem", { name: "Settings" }).click();
	const dialog = page.getByRole("dialog", { name: "Video settings" });
	await expect(dialog).toBeVisible();
	const poster = String(await video.getAttribute("poster"));
	for (const [prop, file] of [
		["srcHvc1", result.files[1]],
		["poster", result.files[2]],
	]) {
		const field = dialog.locator(
			`[data-asset-field][aria-labelledby="postkit-field-${prop}-label"]`,
		);
		await expect(field).toContainText(path.parse(file).name);
		await expect(field.locator("img")).toHaveAttribute("src", poster);
	}
	await settleFrames(page);
	await page.keyboard.press("Escape");
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await diskBecomes(
		page,
		readDisk,
		before,
		"one ⌘Z removes the video and its imports",
	);
	for (const file of result.files)
		await expect
			.poll(() => existsSync(path.join(directory, file)), {
				message: `${file} leaves the post for the trash`,
			})
			.toBe(false);
};

export const pqUpload = async ({
	page,
	readDisk,
	directory,
}: ContractContext) => {
	test.setTimeout(UPLOAD_TIMEOUT);
	const result = await pickVideo(page, await buildHdrClip(), ANCHOR);
	await expectUploadBytes(page, readDisk, "pq", result);
	const tags = await posterTags(path.join(directory, result.files[2]));
	expect(tags, "a PQ clip gets the gain-map poster").toMatchObject({
		resolution: "640x360",
		depth: "8",
		cicp: "1/13/6",
		alternateTransfer: "SMPTE ST 2084, ITU BT.2100 PQ",
	});
	expect(tags.headroom).toBeGreaterThan(1);
	await expectPosterShown(page, "pq", result, directory);
};
