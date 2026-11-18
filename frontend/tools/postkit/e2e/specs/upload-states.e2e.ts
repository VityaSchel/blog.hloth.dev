import { expect, test } from "@playwright/test";
import path from "node:path";
import { frontendRoot } from "../helpers/paths";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { dropTransfer } from "../helpers/media";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { second } from "../helpers/surfaces";
import { converting, mockMedia, ok } from "../helpers/upload-mock";
import { shootStates } from "../helpers/upload-shots";
import { figures, toastText, uploadCard } from "../helpers/upload";
import { quiesce } from "../helpers/settle";

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

const png = path.join(frontendRoot, "public/favicon-96x96.png");

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const status = (card: ReturnType<typeof uploadCard>) =>
	card.locator("[data-upload-status]");

test("every upload state shows inline with progress, then the image lands in its place", async ({
	page,
}) => {
	const media = await mockMedia(page);
	await dropTransfer(page, second(page), png, "IMG_4032.HEIC");
	const card = uploadCard(page, "IMG_4032.HEIC");
	await expect(card).toHaveAttribute("data-upload-phase", "uploading");
	await expect(status(card)).toContainText("Uploading");
	await expect(card.getByRole("progressbar")).toBeVisible();
	await shootStates(page, "uploading", card);
	media.set({ phase: "queued", ahead: 2, progress: null });
	await expect(status(card)).toHaveText("Waiting · 2 ahead");
	await shootStates(page, "queued", card);
	media.set({ phase: "probing", ahead: 0, progress: { phase: "probing" } });
	await expect(status(card)).toHaveText("Reading the file");
	media.set(converting("hdr", 1, 3));
	await expect(status(card)).toHaveText("HDR · 1 of 3 sizes");
	await expect(card).toContainText("42%");
	await shootStates(page, "converting-hdr", card);
	media.set(converting("still", 1, 2));
	await expect(status(card)).toHaveText("Converting to AVIF");
	await expect(card).toContainText("56%");
	await expect(card.getByRole("progressbar")).toHaveAttribute(
		"data-working",
		"",
	);
	media.set({ phase: "finishing", ahead: 0, progress: { phase: "finishing" } });
	await expect(status(card)).toHaveText("Saving");
	await shootStates(page, "finishing", card);
	const before = await figures(page).count();
	media.respond(ok("deadbeef"));
	await expect(card).toHaveCount(0);
	await expect(figures(page)).toHaveCount(before + 1);
	await waitForSaved(page);
});

test("the author keeps typing while a file converts", async ({ page }) => {
	const media = await mockMedia(page);
	await dropTransfer(page, second(page), png, "photo.png");
	await expect(uploadCard(page, "photo.png")).toBeVisible();
	await typeAtFixtureEnd(page, " meanwhile");
	await expect(page.locator(".postkit-content")).toContainText("meanwhile");
	media.respond(ok("deadbeef"));
	await expect(uploadCard(page, "photo.png")).toHaveCount(0);
	await waitForSaved(page);
	await waitForDisk(
		(source) =>
			source.includes("meanwhile") &&
			/Second paragraph[\s\S]*<Image src=\{banner\} alt="" \/>|<Image src=\{banner\} alt="" \/>\s*\n\nSecond paragraph/.test(
				source,
			),
	);
});

test("cancel removes the card, tells the server, and inserts nothing", async ({
	page,
}) => {
	const media = await mockMedia(page);
	const before = await figures(page).count();
	await dropTransfer(page, second(page), png, "photo.png");
	const card = uploadCard(page, "photo.png");
	media.set(converting("still", 0, 1));
	await expect(status(card)).toHaveText("Converting to AVIF");
	await card
		.getByRole("button", { name: "Cancel upload of photo.png" })
		.click();
	await expect(card).toHaveCount(0);
	await expect.poll(() => media.deleted.length).toBeGreaterThan(0);
	await media.respond(ok("deadbeef"));
	await quiesce(page);
	await expect(figures(page)).toHaveCount(before);
	expect((await page.evaluate(() => window.__postkit!.snapshot())).dirty).toBe(
		false,
	);
});

test("a deterministic failure explains why and offers no retry", async ({
	page,
}) => {
	const media = await mockMedia(page);
	await dropTransfer(page, second(page), png, "cat.gif");
	const card = uploadCard(page, "cat.gif");
	await expect.poll(() => media.pending().length).toBe(1);
	media.respond({
		status: "error",
		message: "Animated images aren't supported.",
		retry: false,
	});
	await expect(card).toHaveAttribute("data-upload-phase", "failed");
	await expect(card.getByRole("button", { name: "Retry" })).toHaveCount(0);
	await expect(
		card.getByRole("button", { name: "Dismiss cat.gif" }),
	).toBeVisible();
});

test("a failed upload explains why, offers retry, and succeeds on retry", async ({
	page,
}) => {
	const media = await mockMedia(page);
	const before = await figures(page).count();
	await dropTransfer(page, second(page), png, "broken.heic");
	const card = uploadCard(page, "broken.heic");
	await expect.poll(() => media.pending().length).toBe(1);
	media.respond({
		status: "error",
		message:
			"The converter stopped responding (the avifenc step took over 180 s), so it was stopped. Retry, or choose another file.",
		detail: "postkit: step ceiling: avifenc ran past 180 s",
	});
	await expect(card).toHaveAttribute("data-upload-phase", "failed");
	await expect(status(card)).toHaveText(/converter stopped responding/);
	await card.getByRole("button", { name: "Details" }).click();
	await expect(page.locator("[data-postkit-error-details]")).toContainText(
		"step ceiling",
	);
	await page.keyboard.press("Escape");
	await expect(toastText(page)).toContainText("Couldn't add the image");
	await shootStates(page, "failed", card);
	await card.getByRole("button", { name: "Retry" }).click();
	await expect(card).toHaveAttribute("data-upload-phase", "uploading");
	await expect.poll(() => media.pending().length).toBe(1);
	media.respond(ok("deadbeef"));
	await expect(card).toHaveCount(0);
	await expect(figures(page)).toHaveCount(before + 1);
});
