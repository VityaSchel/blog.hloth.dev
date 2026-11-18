import { expect, test, type Locator, type Page } from "@playwright/test";
import { blockHandle } from "../helpers/editor";
import { escape, openHeaderSurface, openListbox } from "../helpers/surfaces";
import {
	MENU_TIER,
	PANEL_TIER,
	expectConcentric,
	geometry,
	shootThemes,
	type Corner,
	type Tier,
} from "../helpers/styles";
import { hoverBlockStart, resetRealPost } from "../helpers/real-post";
import { expectContained } from "../helpers/bounds";
import {
	calloutSettings,
	codeLanguage,
	openOpaquePost,
} from "../helpers/real-openers";

const check = async (
	page: Page,
	name: string,
	surface: Locator,
	control: string,
	tier: Tier,
	corner: Corner = "top-left",
) => {
	await shootThemes(page, surface, name);
	expectConcentric(name, await geometry(surface, control, corner), tier);
	await expectContained(surface, name);
};

test.describe("real post · concentric geometry", () => {
	test.use({ deviceScaleFactor: 2 });

	test.beforeEach(({ page }) => openOpaquePost(page));

	test.afterEach(({ page }) => resetRealPost(page));

	test("e · header surfaces, selects, inspector and source are concentric", async ({
		page,
	}) => {
		test.setTimeout(180_000);
		const banner = await openHeaderSurface(
			page,
			"Banner settings",
			"Banner settings",
		);
		await check(page, "banner", banner, "button", PANEL_TIER, "top-right");
		await check(
			page,
			"banner-end",
			banner,
			"button",
			PANEL_TIER,
			"bottom-left",
		);
		await escape(page, banner);

		const date = await openHeaderSurface(
			page,
			"Edit published at:",
			"Published at:",
		);
		await check(page, "date", date, "button", PANEL_TIER);
		await check(page, "date-end", date, "input", PANEL_TIER, "bottom-left");
		await escape(page, date);

		const readTime = await openHeaderSurface(
			page,
			"Edit read time",
			"Read time",
		);
		await check(page, "read-time", readTime, "input", PANEL_TIER);
		await escape(page, readTime);

		const category = await openListbox(page, page.getByLabel("Category"));
		await check(page, "category", category, '[role="option"]', MENU_TIER);
		await escape(page, category);

		const languages = await codeLanguage(page);
		await check(page, "code-language", languages, '[role="option"]', MENU_TIER);
		await escape(page, languages);

		const opaque = page.locator(".postkit-content .postkit-opaque").first();
		await hoverBlockStart(page, opaque);
		const handle = await blockHandle(page).evaluate((element) =>
			Array.from(element.querySelectorAll("button")).map((button) => {
				const style = getComputedStyle(button);
				return [style.width, style.height, style.borderRadius].join(" ");
			}),
		);
		expect(handle).toEqual(["24px 24px 6px", "24px 24px 6px"]);
		await shootThemes(page, blockHandle(page), "handle");
		await page.getByRole("button", { name: "Block actions" }).click();
		await page.getByRole("menuitem", { name: "Edit source" }).click();
		const source = page.getByRole("dialog", { name: "Block source" });
		await expect(source).toBeVisible();
		await check(page, "source", source, "button", PANEL_TIER, "top-right");
		await check(
			page,
			"source-end",
			source,
			"button",
			PANEL_TIER,
			"bottom-right",
		);
		await escape(page, source);

		const inspector = await calloutSettings(page);
		await check(
			page,
			"inspector-callout",
			inspector,
			"button",
			PANEL_TIER,
			"top-right",
		);
		await escape(page, inspector);
	});
});
