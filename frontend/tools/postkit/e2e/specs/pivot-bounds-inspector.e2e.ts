import { expect, test, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "../helpers/editor";
import { openRealPost } from "../helpers/real-post";
import { escape } from "../helpers/surfaces";
import { clickVisible, expectContained } from "../helpers/bounds";

const EDGE = 8;
const STEP = 160;

type Placement = {
	y: number;
	shown: boolean;
	left: number;
	top: number;
	right: number;
	bottom: number;
};

const figures = (page: Page) =>
	page.locator('.postkit-content > figure[data-component="Image"]');

const inspector = (page: Page) =>
	page.getByRole("dialog", { name: "Image settings" });

const sweep = (panel: Locator, step: number) =>
	panel.evaluate(async (element, step) => {
		const frame = () =>
			new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
		const end = document.documentElement.scrollHeight - innerHeight;
		const stops = Array.from(
			{ length: Math.ceil(end / step) + 1 },
			(_, index) => Math.min(index * step, end),
		);
		const placements: Placement[] = [];
		for (const y of [...stops, ...[...stops].reverse()]) {
			window.scrollTo(0, y);
			for (let wait = 0; wait < 3; wait += 1) await frame();
			const box = element.getBoundingClientRect();
			placements.push({
				y: window.scrollY,
				shown:
					element.isConnected &&
					element.checkVisibility({
						visibilityProperty: true,
						opacityProperty: true,
					}),
				left: box.left,
				top: box.top,
				right: innerWidth - box.right,
				bottom: innerHeight - box.bottom,
			});
		}
		return placements;
	}, step);

const margin = ({ left, top, right, bottom }: Placement) =>
	Math.min(left, top, right, bottom);

for (const size of [
	{ width: 1280, height: 900 },
	{ width: 1600, height: 900 },
]) {
	const at = `${size.width}×${size.height}`;

	test.describe(`pivot · Image inspector bounds on the real post at ${at}`, () => {
		test.use({ viewport: size });

		test.beforeEach(async ({ page }) => {
			await openRealPost(page);
			await expect(figures(page)).toHaveCount(2);
		});

		test(`e · the Image inspector keeps 8px inside the viewport at every scroll at ${at}`, async ({
			page,
		}) => {
			for (let index = 0; index < 2; index += 1) {
				const image = figures(page).nth(index).locator("img");
				await figures(page).nth(index).scrollIntoViewIfNeeded();
				await expect(image).toBeVisible();
				for (let top = -200; top <= 700; top += 20) {
					await image.evaluate(
						(element, at) =>
							window.scrollBy(0, element.getBoundingClientRect().top - at),
						top,
					);
					await clickVisible(page, image);
					await expect(inspector(page)).toBeVisible();
					await settleFrames(page);
					const where = `image ${index} at ${top}`;
					await expectContained(inspector(page), where);
					const box = (await inspector(page).boundingBox())!;
					expect(box.y, where).toBeGreaterThanOrEqual(EDGE - 0.5);
					expect(box.y + box.height, where).toBeLessThanOrEqual(
						size.height - EDGE + 0.5,
					);
					await escape(page, inspector(page));
					await page.keyboard.press("Escape");
				}
			}
		});

		test(`e · the open Image inspector stays 8px inside the viewport across the full scroll at ${at}`, async ({
			page,
		}) => {
			for (let index = 0; index < 2; index += 1) {
				const image = figures(page).nth(index).locator("img");
				await figures(page).nth(index).scrollIntoViewIfNeeded();
				await clickVisible(page, image);
				await expect(inspector(page)).toBeVisible();
				await settleFrames(page);
				const placements = await sweep(inspector(page), STEP);
				const shown = placements.filter((placement) => placement.shown);
				const worst = Math.min(...shown.map(margin));
				console.log(
					`[inspector-scroll] ${at} image ${index}: ${placements.length} stops, ${shown.length} shown, min margin ${worst.toFixed(1)}px, scrollY 0–${Math.max(...placements.map((placement) => placement.y))}`,
				);
				expect(placements.length).toBeGreaterThan(40);
				expect(
					placements.filter(
						(placement) => placement.shown && margin(placement) < EDGE,
					),
				).toEqual([]);
				expect(shown).toHaveLength(placements.length);
				await expect(inspector(page)).toBeVisible();
				await escape(page, inspector(page));
				await page.keyboard.press("Escape");
			}
		});
	});
}
