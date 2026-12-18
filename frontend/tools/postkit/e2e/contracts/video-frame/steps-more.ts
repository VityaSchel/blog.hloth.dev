import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import type { ContractContext } from "../run";
import { waitForSaved } from "../../helpers/editor";
import { sha256 } from "../../helpers/hdr";
import { buildCountingClip } from "../../helpers/frame-clip";
import { pickVideo, posterTags } from "../../helpers/hdr-poster";
import { ANCHOR, shownVideo, videoSettings } from "../video-poster/page";
import {
	answered,
	canonical,
	chooseButton,
	chosen,
	CLIPS,
	expectDisk,
	openPicker,
	picker,
	posterCode,
	readout,
	stepTo,
} from "./page";
import { posterShown, STEP_TIMEOUT, undoRedo } from "./steps";

const PANEL = "[data-postkit-inspector]";

export const pqFrame = async ({
	page,
	readDisk,
	directory,
}: ContractContext) => {
	test.setTimeout(STEP_TIMEOUT);
	const upload = await pickVideo(page, await buildCountingClip("pq"), ANCHOR);
	const hash = path.basename(upload.files[0], ".webm");
	expect(hash).toBe(CLIPS.pq);
	const panel = await videoSettings(page, shownVideo(page, upload));
	const dialog = await openPicker(page, panel);
	const five = Array.from({ length: 5 }, () => "ArrowRight");
	await stepTo(page, five, 5, "0:00.500 · frame 6 of 30");
	const response = answered(page);
	await dialog.getByRole("button", { name: "Use this frame" }).click();
	const result = await chosen(response);
	const picked = `${hash}-poster-500ms.avif`;
	expect(result.files).toEqual([picked]);
	const file = path.join(directory, picked);
	const tags = await posterTags(file);
	expect(tags, "the chosen PQ frame is a gain-map poster").toMatchObject({
		resolution: "640x360",
		depth: "8",
		cicp: "1/13/6",
		alternateTransfer: "SMPTE ST 2084, ITU BT.2100 PQ",
	});
	expect(tags.headroom).toBeGreaterThan(1);
	expect(await posterCode(file), "its base shows frame 6").toBe(5);
	await expectDisk(page, readDisk, "pq", (disk) =>
		canonical(disk, hash, upload, result.identifiers[0]),
	);
	await posterShown(page, file, 5);
	const settled = await readDisk();
	const again = await openPicker(page, panel);
	await expect(readout(page), "it reopens at the chosen frame").toHaveText(
		"0:00.500 · frame 6 of 30",
	);
	await page.keyboard.press("ArrowRight");
	await page.keyboard.press("Escape");
	await expect(again).toHaveCount(0);
	await expect(chooseButton(panel)).toBeFocused();
	await waitForSaved(page);
	expect(await readDisk(), "Esc changes nothing").toBe(settled);
};

export const carouselFrame = async ({
	page,
	readDisk,
	directory,
}: ContractContext) => {
	test.setTimeout(STEP_TIMEOUT);
	const upload = await pickVideo(page, await buildCountingClip("sdr"), ANCHOR);
	const hash = path.basename(upload.files[0], ".webm");
	const settings = await videoSettings(page, shownVideo(page, upload));
	await settings.getByRole("radio", { name: "Carousel" }).click();
	const panel = page.locator(PANEL);
	await expect(panel).toContainText("Item 1 of 1");
	await waitForSaved(page);
	const before = await readDisk();
	expect(before).toContain(`\t<Video src={${upload.identifiers[0]}}`);
	const old = upload.files[2];
	const oldSha = sha256(await readFile(path.join(directory, old)));
	const first = await openPicker(page, panel);
	await page.keyboard.press(" ");
	await expect(first.getByRole("button", { name: "Pause" })).toBeVisible();
	await expect(readout(page), "playing moves the readout").not.toHaveText(
		"0:00.000 · frame 1 of 30",
	);
	await page.keyboard.press(" ");
	await expect(first.getByRole("button", { name: "Play" })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(first).toHaveCount(0);
	await expect(panel, "Esc closes only the picker").toBeVisible();
	await expect(chooseButton(panel)).toBeFocused();
	await waitForSaved(page);
	expect(await readDisk(), "Esc changes nothing").toBe(before);
	const second = await openPicker(page, panel);
	await expect(readout(page)).toHaveText("0:00.000 · frame 1 of 30");
	await stepTo(page, ["End"], 29, "0:02.900 · frame 30 of 30");
	const response = answered(page);
	await page.keyboard.press("ControlOrMeta+Enter");
	await expect(second).toHaveCount(0);
	const result = await chosen(response);
	const picked = `${hash}-poster-2900ms.avif`;
	expect(result.files).toEqual([picked]);
	await expectDisk(page, readDisk, "carousel", (disk) =>
		canonical(disk, hash, upload, result.identifiers[0]),
	);
	expect(await posterCode(path.join(directory, picked))).toBe(29);
	await posterShown(page, path.join(directory, picked), 29);
	await expect(picker(page)).toHaveCount(0);
	const swap = { directory, old, oldSha, chosen: picked };
	await undoRedo(page, readDisk, swap, before);
};
