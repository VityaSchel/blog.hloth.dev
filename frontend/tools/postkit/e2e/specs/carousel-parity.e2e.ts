import { expect, test, type Page } from "@playwright/test";
import { settleFrames, waitForRenders, waitForSaved } from "../helpers/editor";
import {
	openRealPost,
	readRealPost,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { expectFormParity, openRenderable } from "../helpers/image-chain";

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ timeout: 240_000 });

const item = (page: Page, alt: string) =>
	page
		.locator(
			'.postkit-content [data-component="Carousel"] figure[data-component="Image"]',
		)
		.filter({ has: page.locator(`img[alt="${alt}"]`) });

test.describe("carousel parity after a keyboard reorder", () => {
	test.afterEach(({ page }) => resetRealPost(page));

	test("⇧⌘→ reorders and the page renders the same carousel", async ({
		page,
	}) => {
		const pair =
			'<Carousel>\n\t<Image alt="tall" src={imga47d9fb73} />\n\t<Image alt="wide" src={imgf0a77f269} />\n</Carousel>';
		const renderable = await openRenderable(page);
		await writeRealPost(
			renderable.replace("\n## Images", `\n${pair}\n\n## Images`),
		);
		await openRealPost(page);
		await page
			.locator('.postkit-content [data-component="Carousel"]')
			.scrollIntoViewIfNeeded();
		await waitForRenders(page);
		await item(page, "tall").locator(".img-container").click();
		await settleFrames(page);
		await page.keyboard.press("Shift+ControlOrMeta+ArrowRight");
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost())
			.toContain('alt="wide" src={imgf0a77f269} />\n\t<Image alt="tall"');
		await page.keyboard.press("Escape");
		await settleFrames(page);
		await expectFormParity(
			page,
			"Carousel",
			0,
			"carousel-reordered",
			[720, 1280],
		);
	});
});
