import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { openRealPost, resetRealPost } from "../helpers/real-post";
import { dropTransfer } from "../helpers/media";
import { frontendRoot } from "../helpers/paths";

const PNG = path.join(frontendRoot, "public/favicon-96x96.png");
const NAME = "IMG_20260412_183015_exported_from_icloud_photos.png";
const ANCHOR = "Itatur? Quiatae cullecum";
const FOCUS_TARGETS = [null, "[aria-label=Log]", "button:text-is('Close')"];

const failMedia = (page: Page) =>
	page.route(
		(url) => url.pathname === "/_editor/media",
		(route) =>
			route.request().method() === "POST"
				? route.fulfill({ status: 500, body: "Internal Server Error" })
				: route.fulfill({ status: 404, json: { status: "unknown" } }),
	);

const focusInDialog = (page: Page) =>
	page.evaluate(() =>
		Boolean(
			document
				.querySelector("[data-postkit-error-details]")
				?.contains(document.activeElement),
		),
	);

const openDetails = async (page: Page) => {
	await failMedia(page);
	const anchor = page
		.locator(".postkit-content > p", { hasText: ANCHOR })
		.first();
	await anchor.scrollIntoViewIfNeeded();
	await dropTransfer(page, anchor, PNG, NAME);
	const region = page.getByRole("region", { name: `Upload ${NAME}` });
	await expect(region).toHaveAttribute("data-upload-phase", "failed");
	await region.getByRole("button", { name: "Details" }).click();
	const dialog = page.locator("[data-postkit-error-details]");
	await expect(dialog).toBeVisible();
	return dialog;
};

export const errorDetailsCopySuite = () =>
	test.describe("real post · error details dialog", () => {
		test.afterEach(({ page }) => resetRealPost(page));

		for (const width of [720, 1280])
			test(`Mod-Enter copies the log at ${width}`, async ({
				page,
				browserName,
			}) => {
				if (browserName === "chromium")
					await page
						.context()
						.grantPermissions(["clipboard-read", "clipboard-write"]);
				await page.setViewportSize({ width, height: 900 });
				await openRealPost(page);
				const dialog = await openDetails(page);
				const copy = dialog.locator("[data-details-copy]");
				for (const target of FOCUS_TARGETS) {
					await expect(copy).toContainText("Copy log");
					if (target) await dialog.locator(target).focus();
					expect(await focusInDialog(page)).toBe(true);
					await page.evaluate(() => navigator.clipboard.writeText("-"));
					await page.keyboard.press("ControlOrMeta+Enter");
					await expect(copy).toContainText("Copied");
					await expect
						.poll(() => page.evaluate(() => navigator.clipboard.readText()))
						.toContain("Internal Server Error");
					await expect(dialog).toBeVisible();
				}
				await page.keyboard.press("Escape");
				await expect(dialog).toHaveCount(0);
			});
	});
