import { expect, test, type Page } from "@playwright/test";
import { waitForRenders, waitForSaved } from "../helpers/editor";
import {
	closeMenus,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	editorBlock,
	editorBlocks,
	expectFile,
	formItem,
	openForms,
	pickForm,
	WIDTHS as ALL_WIDTHS,
} from "../helpers/image-forms";
import { AUTHOR_WIDTH, gateOr } from "../helpers/deep";

import {
	CAPTIONED,
	CAROUSEL,
	chain,
	expectFormParity,
	openRenderable,
	PAIR,
	PANORAMA,
	PLAIN,
	wrap,
} from "../helpers/image-chain";
import { inspectorChain, shootThemes } from "../helpers/inspector-chain";

const WIDTHS = gateOr(ALL_WIDTHS, [AUTHOR_WIDTH]);

const submenuCloses = (page: Page) =>
	page.evaluate(
		() =>
			new Promise<boolean>((resolve) => {
				const start = performance.now();
				const tick = () => {
					if (!document.querySelector('[role="menu"][aria-label="Turn into"]'))
						return resolve(true);
					if (performance.now() - start > 1500) return resolve(false);
					requestAnimationFrame(tick);
				};
				tick();
			}),
	);

const topLevelImages = (source: string) =>
	source.match(/^<Image\b/gm)?.length ?? 0;

test.use({ deviceScaleFactor: 2 });

test.describe("real post · image, panorama and carousel conversions", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	for (const width of WIDTHS)
		test(`a · the block menu converts image → panorama → carousel → image at ${width}`, async ({
			page,
		}) => {
			test.setTimeout(480_000);
			await page.setViewportSize({ width, height: 900 });
			await chain(
				page,
				PLAIN,
				1,
				["Panorama", "Carousel", "Image"],
				width === 720 ? "plain" : null,
			);
		});

	test("b · a captioned image keeps src, alt, flags and caption through every form", async ({
		page,
	}) => {
		test.setTimeout(480_000);
		await page.setViewportSize({ width: 720, height: 900 });
		await chain(
			page,
			CAPTIONED,
			0,
			["Carousel", "Panorama", "Image"],
			"captioned",
		);
	});

	test("c · the post's own panorama and carousel unwrap and rewrap by hand-written form", async ({
		page,
	}) => {
		test.setTimeout(480_000);
		await page.setViewportSize({ width: 720, height: 900 });
		const inner = '<Image alt="" src={imgf0a77f269} />';
		const renderable = await openRenderable(page);
		const index = topLevelImages(
			renderable.slice(0, renderable.indexOf(PANORAMA)),
		);
		await pickForm(page, editorBlock(page, "Panorama"), "Image");
		await expectFile(page, renderable.replace(PANORAMA, inner));
		await expectFormParity(page, "Image", index, "own-panorama-Image");
		await pickForm(page, editorBlock(page, "Image", index), "Panorama");
		await expectFile(page, renderable);
		await expectFormParity(page, "Panorama", 0, "own-panorama-Panorama");
		const original = await realSource();
		await writeRealPost(original);
		await openRealPost(page);
		await pickForm(page, editorBlock(page, "Carousel"), "Panorama");
		const placeholder = original.replace(
			CAROUSEL,
			wrap("Panorama", '<Image alt="" />'),
		);
		await expectFile(page, placeholder);
		await pickForm(page, editorBlock(page, "Panorama", 1), "Image");
		await expectFile(page, original.replace(CAROUSEL, '<Image alt="" />'));
	});

	test("d · a carousel with several items shows why it cannot become one image", async ({
		page,
	}) => {
		const original = await realSource();
		await writeRealPost(original.replace(CAROUSEL, PAIR));
		await page.reload();
		await waitForRenders(page);
		for (const width of WIDTHS) {
			await page.setViewportSize({ width, height: 900 });
			const submenu = await openForms(page, editorBlock(page, "Carousel"));
			for (const form of ["Image", "Panorama"] as const) {
				const item = formItem(submenu, form);
				await expect(item).toHaveAttribute("aria-disabled", "true");
				await expect(item).toContainText("this carousel has 2 items");
			}
			await expect(formItem(submenu, "Carousel")).toHaveAttribute(
				"aria-checked",
				"true",
			);
			await shootThemes(page, `disabled-${width}`);
			await formItem(submenu, "Image").click({ force: true });
			await closeMenus(page);
		}
		await waitForSaved(page);
		await expect(editorBlocks(page, "Carousel")).toHaveCount(1);
		await expectFile(page, original.replace(CAROUSEL, PAIR));
	});

	for (const width of WIDTHS)
		test(`e · the Image inspector's Display as converts image → panorama → carousel → image at ${width}`, async ({
			page,
		}) => {
			test.setTimeout(480_000);
			await inspectorChain(
				page,
				width,
				["Panorama", "Carousel", "Image"],
				"inspector-e",
			);
		});

	for (const width of WIDTHS)
		test(`i · the Turn into submenu stays open on the first open after load at ${width}`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await openRenderable(page);
			const submenu = await openForms(page, editorBlock(page, "Image", 0));
			expect(await submenuCloses(page), "submenu closed by itself").toBe(false);
			await expect(submenu).toBeVisible();
		});
});
