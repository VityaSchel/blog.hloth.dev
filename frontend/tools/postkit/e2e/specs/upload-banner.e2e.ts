import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { fixtureDirectory, fixtureSlug, readFixture } from "../helpers/server";
import { syncContent } from "../helpers/content-sync";
import { waitForDisk } from "../helpers/disk";
import { shootStates } from "../helpers/upload-shots";
import { makeUploads } from "../helpers/upload-real";
import { holdMediaQueue } from "../helpers/media-lock";
import { armChooser } from "../helpers/file-chooser";

holdMediaQueue();

test.use({ deviceScaleFactor: 2, viewport: { width: 720, height: 900 } });
test.describe.configure({ timeout: 240_000 });

let files: Awaited<ReturnType<typeof makeUploads>>;

test.beforeAll(async () => {
	files = await makeUploads();
});

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const bannerOf = (source: string) =>
	/^banner: "\.\/([^"]+)"$/m.exec(source)?.[1] ?? null;

const panel = (page: Page) =>
	page.getByRole("dialog", { name: "Banner settings" });

const replaceBanner = async (page: Page, file: string) => {
	if (!(await panel(page).isVisible()))
		await page.getByRole("button", { name: "Banner settings" }).click();
	const { picked: chooser } = await armChooser(page);
	await panel(page)
		.getByRole("button", { name: /Replace image/ })
		.click();
	await (await chooser).setFiles(file);
	return panel(page).locator("[data-asset-upload]");
};

test("the banner field shows phases and percent, cancels, and retries", async ({
	page,
}) => {
	const before = bannerOf(await readFixture());
	const row = await replaceBanner(page, files.large);
	await expect(row).toBeVisible();
	await expect(row).toContainText("large.png");
	await expect(row.getByRole("progressbar")).toBeVisible();
	await expect(row.locator("[data-asset-percent]")).toHaveText(/^\d+%$/);
	await expect(row).toHaveAttribute("data-asset-upload", "converting", {
		timeout: 60_000,
	});
	await expect(row).toContainText("Converting to AVIF");
	await shootStates(page, "banner-converting", panel(page));
	await row.getByRole("button", { name: "Cancel upload of large.png" }).click();
	await expect(row).toHaveAttribute("data-asset-upload", "canceled");
	await expect(row).toContainText("Canceled");
	expect(bannerOf(await readFixture())).toBe(before);
	await row.getByRole("button", { name: "Retry" }).click();
	await expect(row).toHaveCount(0, { timeout: 120_000 });
	const source = await waitForDisk(
		(text) => bannerOf(text) !== before && /\.avif$/.test(bannerOf(text) ?? ""),
		15_000,
	);
	expect(existsSync(path.join(fixtureDirectory, bannerOf(source)!))).toBe(true);
});

test("replacing the banner twice keeps the editor loadable after a reload", async ({
	page,
}) => {
	const original = bannerOf(await readFixture());
	await replaceBanner(page, files.small);
	const first = bannerOf(
		await waitForDisk((text) => bannerOf(text) !== original, 60_000),
	)!;
	await replaceBanner(page, files.large);
	const second = bannerOf(
		await waitForDisk(
			(text) => ![original, first].includes(bannerOf(text)),
			120_000,
		),
	)!;
	expect(second).toMatch(/\.avif$/);
	await waitForSaved(page);
	await syncContent(fixtureSlug);
	await page.reload();
	await expect(page.locator(".postkit-content")).toBeVisible({
		timeout: 45_000,
	});
	await waitForRenders(page);
	await expect(page.locator("vite-error-overlay")).toHaveCount(0);
	expect(existsSync(path.join(fixtureDirectory, first))).toBe(true);
});
