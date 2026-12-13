import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { waitForSaved } from "../../helpers/editor";
import { sha256 } from "../../helpers/hdr";
import { buildCountingClip } from "../../helpers/frame-clip";
import { pickVideo } from "../../helpers/hdr-poster";
import { ANCHOR, shownVideo, videoSettings } from "../video-poster/page";
import {
	answered,
	canonical,
	chooseButton,
	chosen,
	closePanels,
	CLIPS,
	expectDisk,
	openPicker,
	posterCode,
	readout,
	shownCode,
	stepTo,
} from "./page";

export const STEP_TIMEOUT = 600_000;

export const posterShown = async (page: Page, file: string, frame: number) => {
	const video = page.locator(
		`.postkit-content figure[data-component="Video"] video[poster*="${path.basename(file, ".avif")}"]`,
	);
	await expect(video, "the editor shows the new poster").toHaveCount(1, {
		timeout: 30_000,
	});
	const served = await page.request.get(
		String(await video.getAttribute("poster")),
	);
	expect(sha256(await served.body()), "served byte for byte").toBe(
		sha256(await readFile(file)),
	);
	await video.scrollIntoViewIfNeeded();
	await page.mouse.move(2, 2);
	await expect
		.poll(() => shownCode(video), {
			message: `the editor shows frame ${frame}`,
		})
		.toBe(frame);
};

export type Swap = {
	directory: string;
	old: string;
	oldSha: string;
	chosen: string;
};

export const undoRedo = async (
	page: Page,
	readDisk: () => Promise<string>,
	swap: Swap,
	before: string,
) => {
	const at = (name: string) => path.join(swap.directory, name);
	const bytes = async (name: string) => sha256(await readFile(at(name)));
	const after = await readDisk();
	const chosenSha = await bytes(swap.chosen);
	await closePanels(page);
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: "⌘Z restores the bytes" })
		.toBe(before);
	await expect
		.poll(() => existsSync(at(swap.old)), { message: "the old poster is back" })
		.toBe(true);
	expect(await bytes(swap.old), "the old poster, byte for byte").toBe(
		swap.oldSha,
	);
	await expect
		.poll(() => existsSync(at(swap.chosen)), {
			message: "the chosen poster goes to the trash",
		})
		.toBe(false);
	await press(page, "history.redo");
	await waitForSaved(page);
	await expect.poll(readDisk, { message: "⇧⌘Z redoes the bytes" }).toBe(after);
	await expect.poll(() => existsSync(at(swap.chosen))).toBe(true);
	expect(await bytes(swap.chosen), "the chosen poster, byte for byte").toBe(
		chosenSha,
	);
	await expect.poll(() => existsSync(at(swap.old))).toBe(false);
};

export const sdrFrame = async ({
	page,
	readDisk,
	directory,
}: ContractContext) => {
	test.setTimeout(STEP_TIMEOUT);
	const upload = await pickVideo(page, await buildCountingClip("sdr"), ANCHOR);
	const hash = path.basename(upload.files[0], ".webm");
	expect(hash).toBe(CLIPS.sdr);
	await waitForSaved(page);
	const before = await readDisk();
	const old = upload.files[2];
	const oldSha = sha256(await readFile(path.join(directory, old)));
	const panel = await videoSettings(page, shownVideo(page, upload));
	const dialog = await openPicker(page, panel);
	await expect(readout(page)).toHaveText("0:00.000 · frame 1 of 30");
	await stepTo(page, ["End"], 29, "0:02.900 · frame 30 of 30");
	await stepTo(page, ["Home"], 0, "0:00.000 · frame 1 of 30");
	const three = ["ArrowRight", "ArrowRight", "ArrowRight"];
	await stepTo(page, three, 3, "0:00.300 · frame 4 of 30");
	await stepTo(page, ["Shift+ArrowRight"], 13, "0:01.300 · frame 14 of 30");
	await stepTo(page, ["ArrowLeft"], 12, "0:01.200 · frame 13 of 30");
	const response = answered(page);
	await page.keyboard.press("ControlOrMeta+Enter");
	await expect(dialog).toHaveCount(0);
	await expect(
		chooseButton(panel),
		"focus returns to the Poster row",
	).toBeFocused();
	const result = await chosen(response);
	const picked = `${hash}-poster-1200ms.avif`;
	expect(result.files).toEqual([picked]);
	await expectDisk(page, readDisk, "sdr", (disk) =>
		canonical(disk, hash, upload, result.identifiers[0]),
	);
	expect(await readDisk()).toBe(
		before
			.replace(
				`import ${upload.identifiers[2]} from "./${old}";`,
				`import ${result.identifiers[0]} from "./${picked}";`,
			)
			.replace(
				`poster={${upload.identifiers[2]}}`,
				`poster={${result.identifiers[0]}}`,
			),
	);
	expect(await posterCode(path.join(directory, picked))).toBe(12);
	await posterShown(page, path.join(directory, picked), 12);
	const swap = { directory, old, oldSha, chosen: picked };
	await undoRedo(page, readDisk, swap, before);
};
