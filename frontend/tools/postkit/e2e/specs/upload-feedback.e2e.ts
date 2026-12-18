import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { frontendRoot } from "../helpers/paths";
import { openEditor, resetFixture, waitForRenders } from "../helpers/editor";
import { second } from "../helpers/surfaces";
import { converting, mockMedia } from "../helpers/upload-mock";
import { SHOT_DIRECTORY } from "../helpers/upload-shots";
import { scrollCardsAway } from "../helpers/upload-offscreen";
import {
	figures,
	imageSettings,
	openImageSettings,
	overlaps,
	toastBox,
	uploadCard,
} from "../helpers/upload";
import { armChooser } from "../helpers/file-chooser";

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

const png = path.join(frontendRoot, "public/favicon-96x96.png");

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const failBatch = async (
	page: Page,
	media: Awaited<ReturnType<typeof mockMedia>>,
	names: string[],
	reason: string,
) => {
	const box = (await second(page).boundingBox())!;
	await second(page).dispatchEvent("drop", {
		dataTransfer: await page.evaluateHandle((files) => {
			const transfer = new DataTransfer();
			for (const name of files)
				transfer.items.add(new File(["x"], name, { type: "image/heic" }));
			return transfer;
		}, names),
		clientX: box.x + 10,
		clientY: box.y + 10,
	});
	await expect.poll(() => media.pending().length).toBe(names.length);
	await scrollCardsAway(page);
	names.forEach(() => media.respond({ status: "error", message: reason }));
};

for (const width of [720, 1280])
	test(`several files get one card each and toasts wrap long messages at ${width}px`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 });
		const media = await mockMedia(page);
		const long = `IMG_${"9".repeat(60)}_final_export_from_lightroom.heic`;
		const reason = `The converter said: ${"avifenc reported an unexpected error ".repeat(6)}`;
		await failBatch(page, media, [long, "second.heic"], reason);
		await expect(page.locator("[data-upload-phase]")).toHaveCount(2);
		const rows = page
			.locator("[data-sonner-toast]")
			.filter({ hasText: "Couldn't convert" });
		await expect(rows).toHaveCount(2);
		const toast = rows.filter({ hasText: "IMG_9" });
		await rows.and(page.locator("[data-front=true]")).hover();
		await expect(toast.locator("[data-description]")).toContainText(
			"The converter said:",
		);
		await expect
			.poll(async () => (await toastBox(toast)).reasonShown)
			.toBe(true);
		const box = await toastBox(toast);
		expect(box.width).toBeGreaterThan(200);
		expect(box.height).toBeGreaterThan(40);
		expect(box.left).toBeGreaterThanOrEqual(8);
		expect(box.right).toBeLessThanOrEqual(width - 8);
		expect(box.reasonShown).toBe(true);
		expect(box.nameTruncated).toBe(true);
		await expect
			.poll(async () => {
				const toastNow = await toastBox(toast);
				for (const card of await page.locator("[data-upload-phase]").all())
					if (overlaps(toastNow, (await card.boundingBox())!)) return true;
				return false;
			})
			.toBe(false);
		for (const colorScheme of ["light", "dark"] as const) {
			await page.emulateMedia({ colorScheme });
			await page.screenshot({
				path: path.join(
					SHOT_DIRECTORY,
					`toast-failure-${width}-${colorScheme}.png`,
				),
				animations: "disabled",
			});
		}
	});

test("the asset field shows the replacement's progress and can cancel it", async ({
	page,
}) => {
	const media = await mockMedia(page);
	await openImageSettings(page, figures(page).first());
	const dialog = imageSettings(page);
	const { picked: chooser } = await armChooser(page);
	await dialog.getByRole("button", { name: "Replace" }).click();
	await (await chooser).setFiles(png);
	const row = dialog.locator("[data-asset-upload]");
	await expect(row).toBeVisible();
	media.set(converting("still", 1, 2));
	await expect(row).toContainText("Converting to AVIF");
	const card = uploadCard(page, "favicon-96x96.png");
	await expect(card).toBeVisible();
	await expect(row.getByRole("progressbar")).toHaveAttribute(
		"aria-valuenow",
		"60",
	);
	await expect(card.getByRole("progressbar")).toHaveAttribute(
		"aria-valuenow",
		"60",
	);
	for (const colorScheme of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme });
		await dialog.screenshot({
			path: path.join(SHOT_DIRECTORY, `asset-field-1280-${colorScheme}.png`),
			animations: "disabled",
			caret: "hide",
		});
	}
	await page.emulateMedia({ colorScheme: "light" });
	await row.getByRole("button", { name: /Cancel upload/ }).click();
	await expect(row).toHaveCount(0);
	await expect(uploadCard(page, "favicon-96x96.png")).toHaveCount(0);
	await expect.poll(() => media.deleted.length).toBeGreaterThan(0);
});
