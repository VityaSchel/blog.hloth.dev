import { expect, test, type Locator } from "@playwright/test";
import { settleFrames, waitForSaved } from "../helpers/editor";
import {
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	COMPONENT_FIXTURE,
	blankIn,
	COMPONENT_STATES,
	carouselImage,
	componentReport,
	imageCarousel,
	panoramaImage,
	selectNode,
	shootState,
} from "../helpers/gallery-components";
import { ringSides } from "../helpers/ring-pixels";
import { emptyCalloutHint, hintContrasts } from "../helpers/hint-contrast";
import { eachTheme } from "../helpers/visual-shots";

const expectPaintedRing = async (target: Locator) => {
	const page = target.page();
	await eachTheme(page, async (theme) => {
		const shares = await ringSides(target, theme);
		console.log(`[ring] ${theme} ${JSON.stringify(shares)}`);
		for (const side of ["left", "right", "top", "bottom"])
			expect(shares[side], `${theme} ${side}`).toBeGreaterThan(0.8);
	});
};

test.use({ deviceScaleFactor: 2, viewport: { width: 1280, height: 900 } });

test.describe("gallery · component states at 2x in both themes", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost(
			`${(await realSource()).trimEnd()}\n${COMPONENT_FIXTURE}`,
		);
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("i · every component state has a fresh light and dark shot", async ({
		page,
	}) => {
		test.setTimeout(240_000);
		const since = Date.now() - 1000;
		for (const state of COMPONENT_STATES) await shootState(page, state);
		expect(await componentReport(since)).toEqual(
			COMPONENT_STATES.map(({ name }) => ({ name, fresh: true })),
		);
	});

	test("i · the empty-line hint reaches 4.5:1 in an empty Callout in both themes", async ({
		page,
	}) => {
		const contrasts = await hintContrasts(await emptyCalloutHint(page));
		console.log(`[hint-contrast] ${JSON.stringify(contrasts)}`);
		for (const { theme, ratio, opaque } of contrasts)
			expect({ theme, opaque, pass: ratio >= 4.5 }).toEqual({
				theme,
				opaque: true,
				pass: true,
			});
	});

	test("i · a selected panorama image rings only the text column", async ({
		page,
	}) => {
		const image = panoramaImage(page);
		await image.scrollIntoViewIfNeeded();
		await selectNode(image);
		await expect(image).toHaveClass(/is-selected/);
		const inspector = page.getByRole("dialog", { name: "Image settings" });
		await expect(inspector).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(inspector).toHaveCount(0);
		await expect(image).toHaveClass(/is-selected/);
		const ring = await image.evaluate((element) => {
			const box = element.getBoundingClientRect();
			const style = getComputedStyle(element);
			const after = getComputedStyle(element, "::after");
			return {
				outline: style.outlineStyle,
				left: Math.round(box.left + Number.parseFloat(after.left)),
				right: Math.round(box.right - Number.parseFloat(after.right)),
				border: after.borderTopStyle,
			};
		});
		expect(ring).toEqual({
			outline: "none",
			left: 300,
			right: 980,
			border: "solid",
		});
		await expectPaintedRing(image);
	});

	test("i · a selected carousel with images paints its ring above them", async ({
		page,
	}) => {
		const carousel = imageCarousel(page);
		await carousel.scrollIntoViewIfNeeded();
		await expect(carousel.locator("img").first()).toBeVisible();
		await selectNode(carousel);
		await expect(carousel).toHaveClass(/is-selected/);
		const inspector = page.getByRole("dialog", { name: "Carousel settings" });
		await expect(inspector).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(inspector).toHaveCount(0);
		await expect(carousel).toHaveClass(/is-selected/);
		await expectPaintedRing(carousel);
	});

	test("i · a clicked image inside a carousel paints its ring on all sides", async ({
		page,
	}) => {
		const image = carouselImage(page);
		await image.scrollIntoViewIfNeeded();
		await expect(image.locator("img")).toBeVisible();
		await image.evaluate((element) => {
			const { top, bottom } = element.getBoundingClientRect();
			window.scrollBy({ top: (top + bottom - innerHeight) / 2 });
		});
		await settleFrames(page);
		const box = (await image.boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await settleFrames(page);
		await expect(image).toHaveClass(/is-selected/);
		const inspector = page.getByRole("dialog", { name: "Image settings" });
		await expect(inspector).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(inspector).toHaveCount(0);
		await expect(image).toHaveClass(/is-selected/);
		const ring = await image.evaluate((element) => ({
			outline: getComputedStyle(element).outlineStyle,
			z: getComputedStyle(element, "::after").zIndex,
		}));
		expect(ring).toEqual({ outline: "none", z: "3" });
		await expectPaintedRing(image);
	});

	test("i · a blank image in a carousel keeps 16px on both sides of its text", async ({
		page,
	}) => {
		const blank = page
			.locator(
				'.postkit-content [data-component="Carousel"] .is-blank [data-blank-card]',
			)
			.first();
		await blank.scrollIntoViewIfNeeded();
		const padding = await blank.evaluate((element) => {
			const style = getComputedStyle(element);
			return [style.paddingLeft, style.paddingRight];
		});
		expect(padding).toEqual(["16px", "16px"]);
	});

	test("i · a click on a blank carousel's padding selects the carousel", async ({
		page,
	}) => {
		const carousel = blankIn("Carousel")(page);
		await carousel.scrollIntoViewIfNeeded();
		await waitForSaved(page);
		const doc = () =>
			page.evaluate(() =>
				JSON.stringify(window.__postkit!.view.state.doc.toJSON()),
			);
		const before = await doc();
		await carousel.hover({ position: { x: 8, y: 4 } });
		const bare = () =>
			carousel.evaluate((element) => {
				const { left, top, width } = element.getBoundingClientRect();
				const hits = (x: number) =>
					document.elementFromPoint(left + x, top + 4) === element;
				return [width / 2, 8, width - 8].find(hits) ?? null;
			});
		await expect.poll(bare).not.toBeNull();
		const padding = { x: (await bare())!, y: 4 };
		await carousel.click({ position: padding });
		await settleFrames(page);
		await page.keyboard.press("Space");
		await settleFrames(page);
		expect(await doc()).toBe(before);
		const selected = await carousel.evaluate((element) => {
			const { selection } = window.__postkit!.view.state;
			const view = window.__postkit!.view;
			return {
				type: selection.toJSON().type,
				same: view.nodeDOM(selection.from) === element,
			};
		});
		expect(selected).toEqual({ type: "node", same: true });
		await expect(carousel).toHaveClass(/is-selected/);
	});
});
