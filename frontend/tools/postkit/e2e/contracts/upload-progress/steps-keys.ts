import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { press } from "../keys";
import { waitForSaved } from "../../helpers/editor";
import { ok } from "../../helpers/upload-mock";
import { card, drop, figures, mocked, startMocked, toasts } from "./page";
import {
	block,
	caretAtEnd,
	expectCaretIn,
	failNextPosts,
	focusInCard,
	neighbourText,
} from "./card-page";

const NAME = "IMG_4520.heic";

export const arrowsAndEscape = async ({ page }: ContractContext) => {
	const media = await startMocked(page, NAME);
	const region = card(page, NAME);
	const above = await neighbourText(page, NAME, -1);
	const below = await neighbourText(page, NAME, 1);
	expect(above, "a paragraph sits above the card").not.toBe("");
	expect(below, "a paragraph sits below the card").not.toBe("");
	await caretAtEnd(page, above);
	await press(page, "upload.focusBelow");
	await expect(region).toBeFocused();
	await press(page, "upload.leave");
	await expectCaretIn(page, above);
	await page.keyboard.type(" Typed after Esc.");
	await expect(block(page, above)).toContainText("Typed after Esc.");
	await expect(region).toBeVisible();
	await press(page, "upload.focusBelow");
	await expect(region).toBeFocused();
	await press(page, "upload.next");
	await expectCaretIn(page, below);
	await press(page, "upload.focusAbove");
	await expect(region).toBeFocused();
	await press(page, "upload.previous");
	await expectCaretIn(page, above);
	expect(media.deleted, "no key so far canceled the upload").toEqual([]);
	await expect(region).not.toHaveAttribute("data-upload-phase", /cancel/);
};

export const backspaceCancels = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const count = await figures(page).count();
	const media = await startMocked(page, NAME);
	await expect.poll(() => media.pending().length).toBe(1);
	const above = await neighbourText(page, NAME, -1);
	await caretAtEnd(page, above);
	await press(page, "upload.focusBelow");
	await expect(card(page, NAME)).toBeFocused();
	await press(page, "upload.cancel");
	await expectCaretIn(page, above);
	await expect(card(page, NAME)).toHaveCount(0);
	await media.respond(ok("canceled"));
	await expect(toasts(page)).toHaveCount(0);
	await expect(figures(page)).toHaveCount(count);
	await waitForSaved(page);
	expect(await readDisk()).toBe(before);
};

export const failedCardKeys = async ({ page }: ContractContext) => {
	const count = await figures(page).count();
	const media = await mocked(page);
	await failNextPosts(page, 2);
	for (const name of ["removed.heic", "retried.heic"]) {
		await drop(page, name);
		await expect(card(page, name)).toHaveAttribute(
			"data-upload-phase",
			"failed",
		);
	}
	const above = await neighbourText(page, "removed.heic", -1);
	await caretAtEnd(page, above);
	await press(page, "upload.focusBelow");
	expect(await focusInCard(page, "removed.heic")).toBe(true);
	await press(page, "upload.next");
	expect(await focusInCard(page, "retried.heic")).toBe(true);
	await press(page, "upload.previous");
	await press(page, "upload.cancel");
	await expect(card(page, "removed.heic")).toHaveCount(0);
	await expectCaretIn(page, above);
	await press(page, "upload.focusBelow");
	await expect(card(page, "retried.heic")).toBeFocused();
	await press(page, "upload.retry");
	await expect(card(page, "retried.heic")).not.toHaveAttribute(
		"data-upload-phase",
		"failed",
	);
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond(ok("retried"));
	await expect(card(page, "retried.heic")).toHaveCount(0);
	await expect(figures(page)).toHaveCount(count + 1);
	await expect(toasts(page)).toHaveCount(0);
};

export const uploadsRegion = async ({ page }: ContractContext) => {
	await startMocked(page, NAME);
	const above = await neighbourText(page, NAME, -1);
	await caretAtEnd(page, above);
	await press(page, "region.next");
	await expect.poll(() => focusInCard(page, NAME)).toBe(true);
	await press(page, "region.next");
	await expectCaretIn(page, above);
	await press(page, "region.previous");
	await expect.poll(() => focusInCard(page, NAME)).toBe(true);
	await press(page, "upload.leave");
	await expectCaretIn(page, above);
	await page.keyboard.type(" Still typing.");
	await expect(block(page, above)).toContainText("Still typing.");
};
