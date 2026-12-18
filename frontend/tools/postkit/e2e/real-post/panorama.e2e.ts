import { expect, test, type Page } from "@playwright/test";
import {
	openRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { renderedPost } from "../helpers/rendered";
import { PANORAMA } from "../helpers/image-chain";
import { selectNode } from "../helpers/gallery-components";
import { settleFrames, waitForRenders } from "../helpers/editor";
import {
	EDITOR_PANORAMA,
	expectFrameOnPicture,
	frameWidth,
	hoverGrip,
	PAGE_PANORAMA,
	showPicture,
	type Rect,
} from "../helpers/panorama-bleed";

const WIDE =
	'<Panorama>\n\t<Image alt="wide" src={placeholder1} />\n</Panorama>';
const WIDTHS = [720, 1280];

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ timeout: 300_000 });

const atWidth = async (pages: Page[], width: number) => {
	for (const target of pages) {
		await target.setViewportSize({ width, height: 900 });
		await settleFrames(target);
	}
};

const expectFullBleed = (picture: Rect, width: number, label: string) =>
	expect(
		{ left: picture.x, right: picture.x + picture.width },
		`${label}: the picture spans the window`,
	).toEqual({ left: 0, right: width });

const expectSameBox = (editor: Rect, page: Rect, label: string) =>
	expect(
		{ x: editor.x, width: editor.width, height: editor.height },
		`${label}: the editor draws the picture where the page does`,
	).toEqual({ x: page.x, width: page.width, height: page.height });

const cases = [
	{ name: "a wide panorama without a width prop", swap: WIDE, alt: "wide" },
	{ name: "the real post's own panorama", swap: PANORAMA, alt: "" },
];

test.describe("a panorama is full-bleed in the editor exactly as on the page", () => {
	test.afterEach(({ page }) => resetRealPost(page));

	for (const { name, swap, alt } of cases)
		test(`${name}: picture, selection frame and grip at 720 and 1280`, async ({
			page,
		}) => {
			await writeRealPost((await realSource()).replace(PANORAMA, swap));
			await openRealPost(page);
			const reader = await renderedPost(page, (article) =>
				article
					.locator(`${PAGE_PANORAMA} img[alt="${alt}"]`)
					.count()
					.then((count) => count === 1),
			);
			for (const width of WIDTHS) {
				const label = `${name} at ${width}`;
				await atWidth([page, reader], width);
				const shown = await showPicture(reader, PAGE_PANORAMA, alt);
				expectFullBleed(shown, await frameWidth(reader), `${label}, page`);
				await waitForRenders(page);
				const drawn = await showPicture(page, EDITOR_PANORAMA, alt);
				expectFullBleed(drawn, await frameWidth(page), `${label}, editor`);
				expectSameBox(drawn, shown, label);
				if (drawn.height <= 600) {
					const handle = await hoverGrip(page, drawn);
					expect(
						{
							top: handle.y,
							over:
								handle.x >= drawn.x &&
								handle.x + handle.width <= drawn.x + drawn.width,
						},
						`${label}: the grip sits on the picture's top edge`,
					).toEqual({ top: drawn.y, over: true });
				}
				await page.mouse.click(
					drawn.x + drawn.width / 2,
					drawn.y + drawn.height / 2,
				);
				await expectFrameOnPicture(page);
				await page.keyboard.press("Escape");
				await selectNode(page.locator(EDITOR_PANORAMA).first());
				await expect(page.locator(EDITOR_PANORAMA).first()).toHaveClass(
					/is-selected/,
				);
				await expectFrameOnPicture(page);
				await page.mouse.move(1, 899);
			}
			await reader.close();
		});
});
