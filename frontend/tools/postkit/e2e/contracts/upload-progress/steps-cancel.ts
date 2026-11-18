import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { converting, mockMedia, ok } from "../../helpers/upload-mock";
import { docHash } from "../../helpers/contract-page";
import {
	card,
	drop,
	editorFocused,
	figures,
	holdDeletes,
	isMedia,
	mocked,
	stage,
	startMocked,
	toasts,
} from "./page";

const NAME = "IMG_4513.heic";

const converting0 = async (page: Page) => {
	const media = await startMocked(page, NAME);
	media.set(converting("still", 0, 1));
	await expect(stage(page, NAME)).toHaveText(/^Converting to AVIF/);
	return media;
};

const cancelButton = (page: Page) =>
	card(page, NAME).getByRole("button", { name: `Cancel upload of ${NAME}` });

export const cancelThroughDelete = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	const media = await converting0(page);
	const deletes = await holdDeletes(page);
	const hash = await docHash(page);
	const count = await figures(page).count();
	await cancelButton(page).click();
	await expect(stage(page, NAME)).toHaveText("Canceling…");
	await expect(
		card(page, NAME).getByRole("img", { name: "Canceling" }),
	).toBeVisible();
	await expect.poll(() => deletes.held.length).toBeGreaterThan(0);
	await deletes.release();
	await expect(card(page, NAME)).toHaveCount(0);
	await expect
		.poll(() => editorFocused(page), "focus returns to the card's position")
		.toEqual({ inEditor: true, caretIn: "Uploads" });
	await media.respond(ok("deadbeef"));
	await expect(toasts(page)).toHaveCount(0);
	expect(await docHash(page), "a cancel writes no history step").toBe(hash);
	expect((await page.evaluate(() => window.__postkit!.snapshot())).dirty).toBe(
		false,
	);
	await expect(figures(page)).toHaveCount(count);
	expect(await readDisk()).toBe(before);
};

export const cancelTooSlow = async ({ page }: ContractContext) => {
	await page.clock.install();
	await converting0(page);
	await holdDeletes(page);
	await cancelButton(page).click();
	await expect(stage(page, NAME)).toHaveText("Canceling…");
	await page.clock.runFor(10_500);
	const region = card(page, NAME);
	await expect(region.locator("[data-upload-title]")).toHaveText(
		"The converter may still be running",
	);
	await expect(region.getByRole("button", { name: "Details" })).toBeVisible();
	await region.getByRole("button", { name: `Dismiss ${NAME}` }).click();
	await expect(region).toHaveCount(0);
	await expect(toasts(page)).toHaveCount(0);
};

export const serverErrorReadsCause = async ({ page }: ContractContext) => {
	await page.route(
		isMedia,
		(route) =>
			route.request().method() === "POST"
				? route.fulfill({ status: 500, body: "Internal Server Error" })
				: route.fulfill({ status: 404, json: { status: "unknown" } }),
		{ times: 2 },
	);
	const count = await figures(page).count();
	await drop(page, NAME);
	const region = card(page, NAME);
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	await expect(region.locator("[data-upload-title]")).toHaveText(
		`Couldn't upload ${NAME}`,
	);
	await expect(stage(page, NAME)).toHaveText(
		"The dev server stopped responding.",
	);
	await expect(page.getByText("Internal Server Error")).toHaveCount(0);
	await region.getByRole("button", { name: "Details" }).click();
	await expect(page.locator("[data-postkit-error-details]")).toContainText(
		"Internal Server Error",
	);
	await page.keyboard.press("Escape");
	const media = await mocked(page);
	await region.getByRole("button", { name: "Retry" }).click();
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond(ok("deadbeef"));
	await expect(region).toHaveCount(0);
	await expect(figures(page)).toHaveCount(count + 1);
};

export const deterministicHasNoRetry = async ({ page }: ContractContext) => {
	const media = await mockMedia(page);
	await drop(page, NAME);
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond({
		status: "error",
		message: "macOS couldn't decode IMG_4513.heic",
		detail: "CGImageSourceCreateImageAtIndex returned nil",
		retry: false,
	});
	const region = card(page, NAME);
	await expect(region.locator("[data-upload-title]")).toHaveText(
		`Couldn't read ${NAME}`,
	);
	await expect(region.getByRole("button", { name: "Retry" })).toHaveCount(0);
	for (const name of ["Choose another file", `Remove ${NAME}`, "Details"])
		await expect(region.getByRole("button", { name })).toBeVisible();
	await expect(
		region.getByRole("group", { name: `Couldn't read ${NAME}` }),
	).toBeVisible();
	await region.getByRole("button", { name: `Remove ${NAME}` }).click();
	await expect(region).toHaveCount(0);
	await expect
		.poll(() => editorFocused(page))
		.toEqual({
			inEditor: true,
			caretIn: "Uploads",
		});
};

export const reloadSendsDelete = async ({ page }: ContractContext) => {
	await converting0(page);
	const deletes: string[] = [];
	page.on("request", (request) => {
		if (request.method() === "DELETE" && request.url().includes("job="))
			deletes.push(request.url());
	});
	await page.reload();
	await page.waitForFunction(() => Boolean(window.__postkit));
	await expect.poll(() => deletes.length).toBeGreaterThan(0);
};
