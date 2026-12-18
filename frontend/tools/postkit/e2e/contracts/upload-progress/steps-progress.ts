import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { ok } from "../../helpers/upload-mock";
import { card, figures, mocked, toasts } from "./page";
import { scrollAway } from "./card-page";
import { dropThree, THREE } from "./steps-toasts";

const progressToast = (page: Page) =>
	toasts(page).filter({ hasText: "Uploading 3 images" });

const cards = (page: Page) => page.locator("[data-upload-slot] [role=region]");

const startThree = async (page: Page) => {
	const media = await mocked(page);
	await dropThree(page);
	await expect(cards(page)).toHaveCount(3);
	await expect.poll(() => media.pending().length).toBeGreaterThan(0);
	await page
		.locator("[data-upload-batch]")
		.evaluate((label) =>
			label.scrollIntoView({ block: "start", behavior: "instant" }),
		);
	await expect(cards(page).last()).toBeInViewport();
	await expect(toasts(page)).toHaveCount(0);
	await scrollAway(page);
	await expect(progressToast(page)).toHaveCount(1);
	return media;
};

export const offScreenProgress = async ({ page }: ContractContext) => {
	const media = await startThree(page);
	const toast = progressToast(page);
	await expect(toast).toHaveAttribute("data-type", "loading");
	await expect(toast.locator("[data-description]")).toContainText("1 of 3 · ");
	await expect(toast.getByRole("progressbar")).toBeVisible();
	await expect(toast.getByRole("button", { name: "Cancel all" })).toBeVisible();
	await expect.poll(() => media.pending()[0]).toBe(THREE[0]);
	await media.respond(ok("progress-0"));
	await expect(toast.locator("[data-description]")).toContainText("2 of 3 · ");
	await toast.getByRole("button", { name: "Show" }).click();
	await expect(card(page, THREE[1])).toBeInViewport();
	await expect(card(page, THREE[1])).toBeFocused();
	await expect(progressToast(page)).toHaveCount(0);
	for (const [index, name] of THREE.slice(1).entries()) {
		await expect.poll(() => media.pending()[0]).toBe(name);
		await media.respond(ok(`progress-${index + 1}`));
	}
	await expect(cards(page)).toHaveCount(0);
	await expect(
		page.locator('.postkit-content > [data-component="Carousel"]'),
	).toBeInViewport();
	await expect(toasts(page)).toHaveCount(0);
};

export const cancelAllIsSilent = async ({ page }: ContractContext) => {
	const count = await figures(page).count();
	const media = await startThree(page);
	await progressToast(page).getByRole("button", { name: "Cancel all" }).click();
	await expect(cards(page)).toHaveCount(0);
	await expect.poll(() => media.deleted.length).toBeGreaterThan(0);
	await expect(toasts(page)).toHaveCount(0);
	await expect(figures(page)).toHaveCount(count);
	await expect(
		page.locator('.postkit-content > [data-component="Carousel"]'),
	).toHaveCount(0);
};
