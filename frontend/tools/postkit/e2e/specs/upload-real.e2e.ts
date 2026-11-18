import { expect, test } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { dropTransfer } from "../helpers/media";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { second } from "../helpers/surfaces";
import { shootStates } from "../helpers/upload-shots";
import {
	figures,
	mediaResponse,
	toastBox,
	toastText,
	uploadCard,
} from "../helpers/upload";
import {
	cardSamples,
	clipped,
	jobSettled,
	makeUploads,
	mediaPostDone,
	postAvifs,
	recordCard,
} from "../helpers/upload-real";
import { quiesce } from "../helpers/settle";
import { holdMediaQueue } from "../helpers/media-lock";
import { holdMediaPosts, scrollCardsAway } from "../helpers/upload-offscreen";

holdMediaQueue();

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 180_000 });

let files: Awaited<ReturnType<typeof makeUploads>>;

test.beforeAll(async () => {
	files = await makeUploads();
});

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const status = (card: ReturnType<typeof uploadCard>) =>
	card.locator("[data-upload-status]");

for (const name of [`${"L".repeat(296)}.png`, `${"фото-".repeat(30)}x.png`])
	test(`a ${name.length}-character file name converts on the real server`, async ({
		page,
	}) => {
		const before = await figures(page).count();
		const response = mediaResponse(page);
		await dropTransfer(page, second(page), files.small, name);
		const result = await response;
		expect(result, JSON.stringify(result)).toMatchObject({ status: "ok" });
		await expect(uploadCard(page, name)).toHaveCount(0);
		await expect(figures(page)).toHaveCount(before + 1);
		if (result.status !== "ok") return;
		await waitForSaved(page);
		await waitForDisk((source) => source.includes(`./${result.files[0]}"`));
	});

for (const width of [720, 1280])
	test(`a damaged file fails in plain words without retry and the toast leaves the card readable at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const name = `${"holiday-".repeat(36)}was-broken.jpg`.slice(-300);
		expect(name).toHaveLength(300);
		const response = mediaResponse(page);
		const release = await holdMediaPosts(page);
		await dropTransfer(page, second(page), files.broken, name);
		const card = uploadCard(page, name);
		await expect(card).toBeVisible();
		await scrollCardsAway(page);
		release();
		expect((await response).status).toBe("error");
		await expect(card).toHaveAttribute("data-upload-phase", "failed");
		await expect(status(card)).toHaveText(
			"This file couldn't be read. It may be damaged or not an image.",
		);
		expect(await clipped(status(card))).toBe(false);
		await expect(card.getByRole("button", { name: "Retry" })).toHaveCount(0);
		const toast = toastText(page);
		await expect(toast).toContainText("Couldn't read");
		await expect(toast.locator("[data-description]")).toHaveText(
			"This file couldn't be read. It may be damaged or not an image.",
		);
		const box = await toastBox(toast);
		expect(box.width).toBeGreaterThan(200);
		expect(box.right).toBeLessThanOrEqual(width - 8);
		expect(box.left).toBeGreaterThanOrEqual(8);
		expect(box.reasonShown).toBe(true);
		await toast.getByRole("button", { name: "Show" }).click();
		await expect(card).toBeInViewport();
		await expect(page.locator("[data-sonner-toast]:visible")).toHaveCount(0);
		await shootStates(page, `real-failed-${width}`, card);
	});

test("a real still conversion reports every phase in order while typing goes on", async ({
	page,
}) => {
	const before = await figures(page).count();
	await recordCard(page, "large.png");
	await dropTransfer(page, second(page), files.large, "large.png");
	await expect(uploadCard(page, "large.png")).toBeVisible();
	const started = Date.now();
	await typeAtFixtureEnd(page, " typed while converting");
	expect(Date.now() - started).toBeLessThan(3000);
	await expect(uploadCard(page, "large.png")).toHaveCount(0, {
		timeout: 120_000,
	});
	await expect(figures(page)).toHaveCount(before + 1);
	const samples = await cardSamples(page);
	const phases = [...new Set(samples.map((sample) => sample.phase))];
	expect([
		["uploading", "converting", "finishing"],
		["uploading", "probing", "converting", "finishing"],
	]).toContainEqual(phases);
	const percents = samples
		.map((sample) => Number(sample.percent))
		.filter((value) => value > 0);
	expect(percents).toEqual([...percents].sort((a, b) => a - b));
	expect(percents.some((value) => value > 15 && value < 96)).toBe(true);
	expect(
		samples.some((sample) => sample.status.startsWith("Converting to AVIF")),
	).toBe(true);
	await waitForSaved(page);
	await waitForDisk(
		(source) =>
			source.includes("typed while converting") &&
			/<Image src=\{img/.test(source),
		15_000,
	);
});

test("cancel during a real conversion deletes the job and adds nothing", async ({
	page,
}) => {
	const before = await figures(page).count();
	const avifs = await postAvifs();
	await dropTransfer(page, second(page), files.large, "large.png");
	const card = uploadCard(page, "large.png");
	await expect(card).toHaveAttribute("data-upload-phase", "converting", {
		timeout: 60_000,
	});
	const deleted = page.waitForResponse(
		(answer) => answer.request().method() === "DELETE",
	);
	const posted = mediaPostDone(page);
	await card
		.getByRole("button", { name: "Cancel upload of large.png" })
		.click();
	await expect(card).toHaveCount(0);
	const answer = await deleted;
	expect(answer.status()).toBe(200);
	await jobSettled(page, new URL(answer.url()).searchParams.get("job")!);
	await posted;
	await quiesce(page);
	await expect(figures(page)).toHaveCount(before);
	expect(await postAvifs()).toEqual(avifs);
	expect((await page.evaluate(() => window.__postkit!.snapshot())).dirty).toBe(
		false,
	);
});
