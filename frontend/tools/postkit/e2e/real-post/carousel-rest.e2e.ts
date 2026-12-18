import { expect, test, type Page } from "@playwright/test";
import {
	openRealPost,
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { expectFormParity } from "../helpers/image-chain";
import { settleFrames, waitForRenders, waitForSaved } from "../helpers/editor";

const BLANK = '<Carousel>\n\t<Image alt="" />\n</Carousel>';
const EMBED = '<Embed url="">\n</Embed>\n\n';
const THREE =
	'<Carousel>\n\t<Image alt="tall" src={imga47d9fb73} />\n\t<Image alt="wide" src={imgf0a77f269} />\n\t<Image alt="banner" src={placeholder1} />\n</Carousel>';
const IMAGES = /\.(avif|webp|png|jpe?g)(\?|$)|_image/;
const STRIP = '.postkit-content > [data-component="Carousel"]';

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ timeout: 300_000 });

const scrollLeft = (page: Page) =>
	page.locator(STRIP).evaluate((element) => element.scrollLeft);

test.describe("a carousel at rest stays where the site puts it (D5)", () => {
	test.afterEach(({ page }) => resetRealPost(page));

	test("a 3-item carousel keeps scrollLeft 0 for 3 s of slow image loads and matches the page at 720 and 1280", async ({
		page,
	}) => {
		await page.route(IMAGES, async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 1500));
			await route.continue();
		});
		await writeRealPost(
			(await realSource()).replace(BLANK, THREE).replace(EMBED, ""),
		);
		await openRealPost(page);
		await page.locator(STRIP).scrollIntoViewIfNeeded();
		await expect(page.locator(`${STRIP} > figure`)).toHaveCount(3);
		const samples = await page.locator(STRIP).evaluate(
			(element) =>
				new Promise<number[]>((resolve) => {
					const taken: number[] = [];
					const timer = setInterval(() => {
						taken.push(element.scrollLeft);
						if (taken.length < 12) return;
						clearInterval(timer);
						resolve(taken);
					}, 250);
				}),
		);
		expect(samples, "the strip never leaves its start").toEqual(
			samples.map(() => 0),
		);
		await page.unrouteAll({ behavior: "wait" });
		await expectFormParity(page, "Carousel", 0, "carousel-rest", [720, 1280]);
		expect(await scrollLeft(page)).toBe(0);
	});

	test("dragging an item inside the strip draws the drop line and moves it (plan §9 part 6, line 6)", async ({
		page,
	}) => {
		await writeRealPost((await realSource()).replace(BLANK, THREE));
		await openRealPost(page);
		const figures = page.locator(`${STRIP} > figure`);
		await expect(figures).toHaveCount(3);
		await figures.nth(1).scrollIntoViewIfNeeded();
		await waitForRenders(page);
		await expect(
			page.locator(`${STRIP}.is-pending, ${STRIP} .is-pending`),
		).toHaveCount(0, { timeout: 30_000 });
		await figures.nth(1).scrollIntoViewIfNeeded();
		await settleFrames(page);
		const from = (await figures.nth(1).boundingBox())!;
		const to = (await figures.nth(0).boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 12 });
		const marker = page.locator(".postkit-carousel-marker");
		await expect(marker, "a drop line shows where it lands").toBeVisible();
		const line = (await marker.boundingBox())!;
		expect(line.x + line.width / 2).toBeLessThan(to.x + 4);
		await page.mouse.up();
		await expect(marker).toHaveCount(0);
		await waitForSaved(page);
		await expect
			.poll(async () =>
				[
					...(
						(await readRealPost()).match(
							/<Carousel>[\s\S]*?<\/Carousel>/,
						)?.[0] ?? ""
					).matchAll(/alt="([^"]*)"/g),
				].map((match) => match[1]),
			)
			.toEqual(["wide", "tall", "banner"]);
	});
});
