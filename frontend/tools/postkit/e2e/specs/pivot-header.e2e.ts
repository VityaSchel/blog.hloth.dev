import { expect, test, type Locator } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { escape, openHeaderSurface, showSlowSave } from "../helpers/surfaces";
import {
	PANEL_TIER,
	bodyFont,
	expectConcentric,
	geometry,
	itemMetrics,
	shootThemes,
	unique,
} from "../helpers/styles";
import { expectContained, scrollY } from "../helpers/bounds";
import { typeAtFixtureEnd } from "../helpers/disk";

test.describe("pivot · header", () => {
	test.use({ deviceScaleFactor: 2 });

	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("d · the banner popover is unclipped and header fields keep the page type", async ({
		page,
	}) => {
		const font = await bodyFont(page);
		const height = (locator: Locator) =>
			locator.evaluate((element) => (element as HTMLElement).offsetHeight);

		const before = await scrollY(page);
		const banner = await openHeaderSurface(
			page,
			"Banner settings",
			"Banner settings",
		);
		expect(await scrollY(page)).toBe(before);
		expect(await height(banner.getByLabel("Banner alt text"))).toBe(
			await height(banner.getByRole("button", { name: "Replace image" })),
		);
		await expectContained(banner, "Banner settings");
		await escape(page, banner);

		await page.getByRole("combobox", { name: "Category" }).click();
		const options = page.getByRole("listbox");
		await expect(options).toBeVisible();
		const metrics = await itemMetrics(options, '[role="option"]');
		expect(metrics.length).toBeGreaterThanOrEqual(3);
		expect(unique(metrics.map((item) => item.fontSize))).toEqual(["14px"]);
		expect(unique(metrics.map((item) => item.fontFamily))).toEqual([font]);
		await escape(page, options);

		const typography = (locator: Locator) =>
			locator.evaluate((element) => {
				const style = getComputedStyle(element);
				return { fontSize: style.fontSize, fontFamily: style.fontFamily };
			});
		for (const [button, name] of [
			["Edit published at:", "Published at:"],
			["set a date", "Updated at:"],
		]) {
			const surface = await openHeaderSurface(page, button, name);
			await expect(surface.getByRole("grid")).toBeVisible();
			expect({
				name,
				...(await typography(surface.getByLabel(`${name} time`))),
			}).toEqual({ name, fontSize: "14px", fontFamily: font });
			await escape(page, surface);
		}

		await page.getByRole("button", { name: "Edit read time" }).click();
		const readTime = page.getByLabel("Read time in minutes");
		await expect(readTime).toBeFocused();
		expect(await typography(readTime)).toEqual({
			fontSize: "14px",
			fontFamily: font,
		});
		await page.keyboard.press("Escape");
	});

	test("e · the status pill and the conflict dialog follow the panel system", async ({
		page,
		browser,
	}) => {
		const status = await showSlowSave(page);
		expect(
			await status.evaluate((element) => {
				const style = getComputedStyle(element);
				return [style.height, style.borderRadius].join(" ");
			}),
		).toBe("32px 10px");
		await shootThemes(page, status, "status");
		await page.unroute("**/_editor/save");
		await waitForSaved(page);

		const other = await browser.newPage({ deviceScaleFactor: 2 });
		try {
			await openEditor(other);
			await waitForRenders(other);
			await page.route("**/_editor/save", (route) => route.abort());
			await typeAtFixtureEnd(page, " pending here");
			await typeAtFixtureEnd(other, " saved there");
			await waitForSaved(other);
			const dialog = page.getByRole("alertdialog", {
				name: "File changed on disk",
			});
			await expect(dialog).toBeVisible({ timeout: 10_000 });
			expectConcentric(
				"conflict",
				await geometry(dialog, "button", "bottom-right"),
				PANEL_TIER,
			);
			await expectContained(dialog, "conflict");
			await shootThemes(page, dialog, "conflict-dialog");
			await page.unroute("**/_editor/save");
			await dialog.getByRole("button", { name: "Load from disk" }).click();
			await expect(dialog).toHaveCount(0);
			await expect(page.locator(".postkit-content")).toContainText(
				"saved there",
			);
		} finally {
			await other.close();
		}
	});
});
