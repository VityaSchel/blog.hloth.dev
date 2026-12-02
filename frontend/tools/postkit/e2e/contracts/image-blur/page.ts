import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { openSettings } from "../../helpers/inspector";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";

export const PANEL = "[data-postkit-inspector]";
export const BLUR = "Blur until clicked";
export const DESCRIPTION = "Blurred on the page until a reader clicks it.";
export const IMAGE_RANGE = '<Image src={imga47d9fb73} alt="" />';

export const standalone = (page: Page) =>
	page
		.locator('.postkit-content > [data-component="Image"]')
		.filter({ hasNot: page.locator(".img-with-background") })
		.first();

export const openImageSettings = async (page: Page) => {
	const image = standalone(page);
	await image.scrollIntoViewIfNeeded();
	await openSettings(page, image, "Image settings", {
		position: { x: 60, y: 60 },
	});
	await settleFrames(page);
};

export const blurSwitch = (page: Page) =>
	page.locator(PANEL).getByRole("switch", { name: BLUR });

export type BlurState = {
	open: boolean | null;
	inert: boolean | null;
	shown: boolean | null;
	filter: string;
};

export const blurState = (figure: Locator): Promise<BlurState> =>
	figure.evaluate((root) => {
		const details = root.querySelector("details");
		const image = root.querySelector(".image-blur img, img")!;
		return {
			open: details?.open ?? null,
			inert: details?.inert ?? null,
			shown: details ? getComputedStyle(details).display !== "none" : null,
			filter: getComputedStyle(image).filter,
		};
	});

export const expectBlurred = async (figure: Locator, message: string) => {
	await expect
		.poll(() => blurState(figure), { message })
		.toMatchObject({ open: false, inert: true, shown: true });
	expect((await blurState(figure)).filter, message).toContain("blur(");
};

export const expectSharp = async (figure: Locator, message: string) => {
	await expect
		.poll(() => blurState(figure), { message })
		.toMatchObject({ open: false, shown: false, filter: "none" });
};

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, name), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk bytes equal ${name}` })
		.toBe(await expectedFile(name));
};
