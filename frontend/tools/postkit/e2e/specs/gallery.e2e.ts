import { expect, test } from "@playwright/test";
import {
	openEditor,
	scrollThrough,
	placeCaret,
	resetFixture,
	selectText,
	settleFrames,
	toolbar,
	waitForRenders,
} from "../helpers/editor";
import { capture } from "../helpers/styles";
import {
	expectedGallery,
	GALLERY_NARROW,
	galleryReport,
	gallerySet,
	shootGallery,
} from "../helpers/gallery";
import {
	realSlug,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { OPAQUE } from "../helpers/real-openers";
import { appendParagraph, fox, second } from "../helpers/surfaces";
import { quiesce } from "../helpers/settle";

test.afterEach(({ page }) => resetFixture(page));
test("gallery of every surface", async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
	await capture(page, "00-page-top");
	await selectText(page, fox(page));
	await capture(toolbar(page), "01-toolbar");
	await toolbar(page).getByRole("button", { name: "Text style" }).click();
	await capture(
		page.getByRole("menu", { name: "Text style" }),
		"02-text-style-menu",
	);
	await page.keyboard.press("Escape");
	await toolbar(page).getByRole("button", { name: "Inline style" }).click();
	await capture(
		page.getByRole("menu", { name: "Inline style" }),
		"03-inline-style-menu",
	);
	await page.keyboard.press("Escape");
	await toolbar(page).getByRole("button", { name: "Link" }).click();
	await capture(page.getByRole("dialog", { name: "Link" }), "04-link-popover");
	await page.keyboard.press("Escape");
	await placeCaret(page, second(page));
	await second(page).hover();
	await capture(page.locator("[data-postkit-handle]"), "05-block-handle");
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Insert below" }).click();
	await capture(
		page.getByRole("dialog", { name: "Insert" }),
		"06-insert-palette",
	);
	await page.keyboard.press("Escape");
	await second(page).hover();
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Turn into" }).hover();
	await settleFrames(page);
	await capture(
		page.getByRole("menu", { name: "Block actions" }),
		"07-block-menu-turn-into",
	);
	await capture(
		page.getByRole("menu", { name: "Turn into" }),
		"07b-turn-into-submenu",
	);
	await page.keyboard.press("Escape");
	await page
		.locator('.postkit-content figure[data-component="Image"] img')
		.click();
	await capture(
		page.getByRole("dialog", { name: "Image settings" }),
		"08-inspector-image",
	);
	await page.keyboard.press("Escape");
	await page
		.locator('.postkit-content [data-component="Callout"] .callout-content')
		.click();
	await page
		.locator('.postkit-content [data-component="Callout"] > span')
		.first()
		.click();
	await capture(
		page.getByRole("dialog", { name: "Callout settings" }),
		"09-inspector-callout",
	);
	await page.keyboard.press("Escape");
	await page.locator('.postkit-content [data-component="Emoji"]').click();
	await capture(
		page.getByRole("dialog", { name: "Replace emoji" }),
		"10-emoji-grid",
	);
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Banner settings" }).click();
	await capture(
		page.getByRole("dialog", { name: "Banner settings" }),
		"11-banner-popover",
	);
	await page.keyboard.press("Escape");
	await capture(page.locator(".postkit-excerpt-wrap"), "12-excerpt-card");
	await capture(page.locator("article > div").first(), "13-header");
	await page.getByRole("button", { name: "Edit read time" }).click();
	await capture(
		page.getByRole("dialog", { name: "Read time" }),
		"14-read-time",
	);
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Edit published at:" }).click();
	await capture(
		page.getByRole("dialog", { name: "Published at:", exact: true }),
		"15-date-calendar",
	);
	await page.keyboard.press("Escape");
	await appendParagraph(page);
	await page.keyboard.type("```");
	await page.keyboard.type("const answer = 42;");
	await page
		.locator(".postkit-content .postkit-code-lang")
		.click({ force: true });
	const highlighted = page.waitForResponse(
		(response) =>
			new URL(response.url()).pathname === "/_editor/highlight" &&
			(response.request().postData() ?? "").includes('"lang":"ts"'),
	);
	await page.getByRole("option", { name: "ts", exact: true }).click();
	await highlighted;
	await quiesce(page);
	await page.locator(".postkit-content .postkit-code").hover();
	await settleFrames(page);
	await capture(
		page.locator(".postkit-content .postkit-code"),
		"16-code-block",
	);
	await page.emulateMedia({ colorScheme: "dark" });
	await settleFrames(page);
	await capture(page, "17-page-dark");
	await placeCaret(page, fox(page));
	await selectText(page, fox(page));
	await capture(toolbar(page), "18-toolbar-dark");
	await placeCaret(page, second(page));
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: "Insert below" }).click();
	await capture(
		page.getByRole("dialog", { name: "Insert" }),
		"19-insert-palette-dark",
	);
	await page.keyboard.press("Escape");
});

for (const width of [0, GALLERY_NARROW])
	test.describe(`gallery · every surface at 2x in both themes${width ? ` at ${width}px` : ""}`, () => {
		const set = gallerySet(width);
		test.use({
			deviceScaleFactor: 2,
			...(width ? { viewport: { width, height: 900 } } : {}),
		});

		test.afterEach(async ({ page }) => {
			await page.unroute("**/_editor/save").catch(() => undefined);
			await resetRealPost(page);
		});

		test(`the 14 surfaces each have a fresh light and dark 2x shot${width ? ` at ${width}px` : ""}`, async ({
			page,
		}) => {
			test.setTimeout(240_000);
			const since = Date.now() - 1000;
			await writeRealPost(`${await realSource()}\n${OPAQUE}\n`);
			await openEditor(page, realSlug);
			await scrollThrough(page);
			await shootGallery(page, set);
			expect(await galleryReport(since, set)).toEqual(expectedGallery(set));
		});
	});
