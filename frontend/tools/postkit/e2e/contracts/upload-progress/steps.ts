import { expect } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { waitForSaved } from "../../helpers/editor";
import { converting, ok } from "../../helpers/upload-mock";
import {
	card,
	deadServer,
	drop,
	figures,
	mocked,
	pauseClock,
	progressNow,
	stage,
	startMocked,
	stoppableServer,
} from "./page";

const HEIC = "IMG_4512.heic";

export const everyStage = async ({ page }: ContractContext) => {
	const errors = collectErrors(page);
	await page.clock.install();
	const before = await figures(page).count();
	const media = await startMocked(page, HEIC);
	const region = card(page, HEIC);
	await expect(region).toHaveAttribute("aria-busy", "true");
	await expect(region.getByRole("progressbar")).toBeVisible();
	expect(
		await region.evaluate((element) =>
			element.contains(document.activeElement),
		),
		"the card never takes focus on its own",
	).toBe(false);
	media.set({ phase: "queued", ahead: 2, progress: null });
	await expect(stage(page, HEIC)).toHaveText("Waiting · 2 ahead");
	media.set({ phase: "probing", ahead: 0, progress: { phase: "probing" } });
	await expect(stage(page, HEIC)).toHaveText("Reading the file");
	const reading = await progressNow(page, HEIC);
	media.set(converting("hdr", 1, 3));
	await expect(stage(page, HEIC)).toHaveText("HDR · 1 of 3 sizes");
	expect(await progressNow(page, HEIC)).toBeGreaterThan(reading);
	await page.clock.runFor(3500);
	await expect(stage(page, HEIC)).toHaveText(/^HDR · 1 of 3 sizes · \d+ s$/);
	media.set(converting("still", 0, 1));
	await expect(stage(page, HEIC)).toHaveText(/^Converting to AVIF · \d+ s$/);
	media.set({ phase: "finishing", ahead: 0, progress: { phase: "finishing" } });
	await expect(stage(page, HEIC)).toHaveText(/^Saving/);
	await expect(
		region.getByRole("button", { name: `Cancel upload of ${HEIC}` }),
	).toHaveAttribute("aria-disabled", "true");
	await media.respond(ok("deadbeef"));
	await expect(region).toHaveCount(0);
	await expect(figures(page)).toHaveCount(before + 1);
	await waitForSaved(page);
	expect(errors, "console errors and page errors").toEqual([]);
};

export const stallThenFail = async ({ page }: ContractContext) => {
	await page.clock.install();
	const before = await figures(page).count();
	const server = await deadServer(page);
	await drop(page, HEIC);
	const region = card(page, HEIC);
	await page.clock.runFor(19_000);
	await expect(stage(page, HEIC)).not.toHaveText(/No word/);
	await page.clock.runFor(2000);
	await expect(stage(page, HEIC)).toHaveText(
		"No word from the dev server for 20 s",
	);
	await expect(region.getByRole("button", { name: "Retry" })).toBeVisible();
	await expect(
		region.getByRole("button", { name: `Cancel upload of ${HEIC}` }),
	).toBeVisible();
	await page.clock.runFor(40_000);
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	await expect(region.locator("[data-upload-title]")).toHaveText(
		`Couldn't upload ${HEIC}`,
	);
	await expect(stage(page, HEIC)).toHaveText(
		"The dev server stopped responding.",
	);
	await server.revive();
	const media = await mocked(page);
	await region.getByRole("button", { name: "Retry" }).click();
	await expect(region).not.toHaveAttribute("data-upload-phase", "failed");
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond(ok("deadbeef"));
	await expect(region).toHaveCount(0);
	await expect(figures(page)).toHaveCount(before + 1);
};

export const realStop = async ({ page }: ContractContext) => {
	await page.clock.install();
	const before = await figures(page).count();
	const server = await stoppableServer(page, converting("hdr", 0, 2));
	await drop(page, HEIC);
	const region = card(page, HEIC);
	await server.asked;
	await pauseClock(page);
	server.answer();
	await expect(stage(page, HEIC)).toHaveText("HDR · 0 of 2 sizes");
	await server.stop();
	await page.clock.runFor(1000);
	await expect(region).toHaveAttribute("data-upload-phase", "converting");
	await page.clock.runFor(18_000);
	await expect(region).toHaveAttribute("data-upload-phase", "converting");
	await expect(stage(page, HEIC)).toHaveText(/^HDR · 0 of 2 sizes · \d+ s$/);
	await page.clock.runFor(2000);
	await expect(stage(page, HEIC)).toHaveText(
		"No word from the dev server for 20 s",
	);
	await page.clock.runFor(40_000);
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	await expect(stage(page, HEIC)).toHaveText(
		"The dev server stopped responding.",
	);
	await expect(region.getByRole("button", { name: "Retry" })).toBeVisible();
	await page.clock.resume();
	await server.restart();
	const media = await mocked(page);
	await region.getByRole("button", { name: "Retry" }).click();
	await expect(region).not.toHaveAttribute("data-upload-phase", "failed");
	await expect.poll(() => media.pending().length).toBe(1);
	await media.respond(ok("deadbeef"));
	await expect(region).toHaveCount(0);
	await expect(figures(page)).toHaveCount(before + 1);
};
