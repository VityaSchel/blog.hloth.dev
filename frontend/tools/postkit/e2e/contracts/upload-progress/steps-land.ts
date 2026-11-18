import { readdir } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { docHash } from "../../helpers/contract-page";
import { waitForRenders, waitForSaved } from "../../helpers/editor";
import { dropTransfer } from "../../helpers/media";
import { realPostFixture } from "../../helpers/paths";
import { mockMedia, ok } from "../../helpers/upload-mock";
import { anchor, card, figures, isMedia, stage, toasts } from "./page";

const BANNER = path.join(realPostFixture, "banner.avif");
const LANDSCAPE = "landscape.avif";
const CAPTION_HEIGHT = 32;
const SLOT = `[data-upload-slot]:has([aria-label="Upload ${LANDSCAPE}"])`;

const textBelow = (page: Page) =>
	page.locator(SLOT).evaluate((slot) => {
		let next = slot.nextElementSibling;
		while (next && next.tagName !== "P") next = next.nextElementSibling;
		return next?.textContent ?? "";
	});

const paragraph = (page: Page, text: string) =>
	page.locator(".postkit-content > p", { hasText: text }).first();

const topOf = (block: Locator) =>
	block.evaluate((element) => element.getBoundingClientRect().top + scrollY);

const landed = (page: Page) =>
	figures(page)
		.locator("img")
		.evaluateAll((images) =>
			images.every(
				(image) => (image as HTMLImageElement).complete && image.clientHeight,
			),
		);

const holdResponse = async (page: Page) => {
	let release = () => {};
	const gate = new Promise<void>((resolve) => (release = resolve));
	await page.route(isMedia, async (route) => {
		if (route.request().method() !== "POST") return route.fallback();
		const response = await route.fetch({ timeout: 120_000 });
		await gate;
		await route.fulfill({ response });
	});
	return release;
};

export const noJump = async ({ page }: ContractContext) => {
	const release = await holdResponse(page);
	const count = await figures(page).count();
	await dropTransfer(page, anchor(page), BANNER, LANDSCAPE);
	const region = card(page, LANDSCAPE);
	await expect(region).toHaveAttribute("data-upload-look", "sized");
	const text = await textBelow(page);
	expect(text, "a paragraph sits below the card").not.toBe("");
	const below = paragraph(page, text);
	await below.click();
	await page.keyboard.press("End");
	await page.keyboard.type(" Typed while it uploads.");
	await expect(below).toContainText("Typed while");
	const before = await topOf(below);
	release();
	await expect(region).toHaveCount(0, { timeout: 120_000 });
	await expect(figures(page)).toHaveCount(count + 1);
	await waitForRenders(page);
	await expect.poll(() => landed(page)).toBe(true);
	const moved = Math.abs((await topOf(below)) - before);
	expect(
		moved,
		"the text below moves by at most a caption",
	).toBeLessThanOrEqual(CAPTION_HEIGHT);
	await waitForSaved(page);
};

export const cancelDuringBytes = async ({
	page,
	readDisk,
	before,
	directory,
}: ContractContext) => {
	const media = await mockMedia(page);
	await page.evaluate(() => {
		const original = XMLHttpRequest.prototype.abort;
		window.__xhrAborts = 0;
		XMLHttpRequest.prototype.abort = function (this: XMLHttpRequest) {
			window.__xhrAborts = (window.__xhrAborts ?? 0) + 1;
			return original.call(this);
		};
	});
	const files = (await readdir(directory)).sort();
	const hash = await docHash(page);
	const count = await figures(page).count();
	const name = "IMG_4514.heic";
	await dropTransfer(page, anchor(page), BANNER, name);
	const region = card(page, name);
	await expect(region).toHaveAttribute("data-upload-phase", "uploading");
	await expect(stage(page, name)).toHaveText(/^Upload/);
	await expect.poll(() => media.pending().length).toBe(1);
	await region
		.getByRole("button", { name: `Cancel upload of ${name}` })
		.click();
	await expect(region).toHaveCount(0);
	expect(await page.evaluate(() => window.__xhrAborts)).toBe(1);
	await media.respond(ok("deadbeef"));
	await expect(toasts(page)).toHaveCount(0);
	expect(await docHash(page), "a cancel writes no history step").toBe(hash);
	await expect(figures(page)).toHaveCount(count);
	expect((await readdir(directory)).sort(), "no file is written").toEqual(
		files,
	);
	expect(await readDisk()).toBe(before);
};

declare global {
	interface Window {
		__xhrAborts?: number;
	}
}
