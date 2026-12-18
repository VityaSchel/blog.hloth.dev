import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { ok } from "../../helpers/upload-mock";
import {
	anchor,
	card,
	drop,
	figures,
	isMedia,
	mocked,
	startMocked,
	toasts,
} from "./page";
import { block, neighbourText, scrollAway } from "./card-page";

const NAME = "IMG_4530.heic";
export const THREE = ["a-first.jpg", "b-second.jpg", "c-third.jpg"];

const landedAfter = (page: Page, text: string) =>
	block(page, text).locator("xpath=following-sibling::*[1]");

export const dropThree = async (page: Page) => {
	const target = anchor(page);
	const box = (await target.boundingBox())!;
	await target.dispatchEvent("drop", {
		dataTransfer: await page.evaluateHandle((names) => {
			const transfer = new DataTransfer();
			for (const name of names)
				transfer.items.add(new File(["x"], name, { type: "image/jpeg" }));
			return transfer;
		}, THREE),
		clientX: box.x + 10,
		clientY: box.y + 10,
	});
};

export const onScreenIsSilent = async ({ page }: ContractContext) => {
	const count = await figures(page).count();
	const media = await startMocked(page, NAME);
	await expect.poll(() => media.pending().length).toBe(1);
	await expect(card(page, NAME)).toBeInViewport();
	await media.respond(ok("visible"));
	await expect(figures(page)).toHaveCount(count + 1);
	await expect(card(page, NAME)).toHaveCount(0);
	await expect(toasts(page)).toHaveCount(0);
};

export const offScreenAdded = async ({ page }: ContractContext) => {
	const count = await figures(page).count();
	const media = await startMocked(page, NAME);
	await expect.poll(() => media.pending().length).toBe(1);
	const above = await neighbourText(page, NAME, -1);
	await scrollAway(page);
	await expect(card(page, NAME)).not.toBeInViewport();
	await media.respond(ok("offscreen"));
	await expect(figures(page)).toHaveCount(count + 1);
	const toast = toasts(page).filter({ hasText: "Image added" });
	await expect(toast).toHaveCount(1);
	await expect(toast).toContainText(NAME);
	const landed = landedAfter(page, above);
	await expect(landed).toHaveAttribute("data-component", "Image");
	await expect(landed).not.toBeInViewport();
	await toast.getByRole("button", { name: "Show" }).click();
	await expect(landed).toBeInViewport();
	await expect(toast).toHaveCount(0);
	await expect(page.locator(".postkit-content")).toBeFocused();
};

export const offScreenThree = async ({ page }: ContractContext) => {
	const media = await mocked(page);
	await dropThree(page);
	await expect.poll(() => media.pending().length).toBeGreaterThan(0);
	await scrollAway(page);
	for (const [index, name] of THREE.entries()) {
		await expect.poll(() => media.pending()[0]).toBe(name);
		await media.respond(ok(`three-${index}`));
	}
	const toast = toasts(page).filter({ hasText: "Added 3 images" });
	await expect(toast).toHaveCount(1);
	const carousel = page.locator(
		'.postkit-content > [data-component="Carousel"]',
	);
	await expect(carousel).toHaveCount(1);
	await toast.getByRole("button", { name: "Show" }).click();
	await expect(carousel).toBeInViewport();
};

export const offScreenFailed = async ({ page }: ContractContext) => {
	const media = await startMocked(page, NAME);
	await expect.poll(() => media.pending().length).toBe(1);
	await scrollAway(page);
	await media.respond({
		status: "error",
		message: "macOS couldn't decode the file",
		detail: "postkit: sips exited 1",
		retry: false,
	});
	const region = card(page, NAME);
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	const toast = toasts(page).filter({ hasText: `Couldn't read` });
	await expect(toast).toHaveCount(1);
	await expect(toast.getByRole("button", { name: "Retry" })).toHaveCount(0);
	await expect(toast.getByRole("button", { name: "Details" })).toBeVisible();
	await toast.getByRole("button", { name: "Show" }).click();
	await expect(region).toBeInViewport();
	await expect(region).toBeFocused();
	await expect(toast).toHaveCount(0);
};

export const offScreenRetriedOnCard = async ({ page }: ContractContext) => {
	const count = await figures(page).count();
	const media = await mocked(page);
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	let left = 1;
	await page.route(isMedia, async (route) => {
		if (route.request().method() !== "POST" || left <= 0)
			return route.fallback();
		left -= 1;
		await held;
		await route.fulfill({ status: 500, body: "Internal Server Error" });
	});
	await drop(page, NAME);
	await scrollAway(page);
	release();
	const region = card(page, NAME);
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	const failed = toasts(page).filter({ hasText: "Couldn't upload" });
	await expect(failed).toHaveCount(1);
	await region.scrollIntoViewIfNeeded();
	await region.getByRole("button", { name: "Retry" }).click();
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond(ok("retried-on-card"));
	await expect(region).toHaveCount(0);
	await expect(figures(page)).toHaveCount(count + 1);
	await expect(failed).toHaveCount(0);
};
