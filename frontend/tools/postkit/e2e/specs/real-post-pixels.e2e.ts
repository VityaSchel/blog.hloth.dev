import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { PANEL_TIER } from "../helpers/styles";
import {
	PIXEL_CHECKS,
	expectStatusPill,
	nearest,
} from "../helpers/pixel-checks";
import { expectPixelConcentric, measureCorner } from "../helpers/pixel-corners";
import { labelStarts, paintedBox } from "../helpers/pixel-boxes";
import { inspectorSpacing } from "../helpers/pixel-panels";
import {
	paletteList,
	paletteRows,
	rowLabels,
	scrollListTo,
	scrollRange,
	walkPalette,
	wheelList,
} from "../helpers/palette-scroll";
import { closeSurface, surfaceNamed } from "../helpers/real-surfaces";
import {
	conflictDialog,
	handleSurface,
	imageInspector,
	palette,
	ANCHOR,
} from "../helpers/real-openers";

const RULES = /^---$/gm;
const ALIGNED_LABELS = {
	uppercase: { "Display as": 12, Position: 12, Source: 12, "Alt text": 12 },
	inline: {
		"Padded background": 20,
		"Show alt as caption": 20,
		"Blur until clicked": 20,
		"Open original on click": 20,
	},
};

test.describe("real post · pixel geometry at every corner", () => {
	test.use({ deviceScaleFactor: 2 });

	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(async ({ page }) => {
		await page.unroute("**/_editor/save").catch(() => undefined);
		await resetRealPost(page);
	});

	test("a · menus, toolbar, link, emoji and image panels are concentric on screen", async ({
		page,
	}) => {
		test.setTimeout(240_000);
		for (const check of PIXEL_CHECKS) {
			const surface = surfaceNamed(check.name);
			const opened = await surface.open(page);
			for (const [corners, css] of check.controls)
				for (const corner of corners) {
					const control = await nearest(opened, css, corner);
					expectPixelConcentric(
						await measureCorner(
							page,
							`${check.name} ${corner}`,
							opened,
							control,
							corner,
							check.tier,
						),
						check.tier,
					);
				}
			await closeSurface(page, surface, opened);
		}
	});

	test("b · the grip is a 24px square 6px from the block (option B)", async ({
		page,
	}) => {
		const handle = await handleSurface(page);
		const buttons = handle.getByRole("button");
		await expect(buttons).toHaveCount(1);
		const grip = await paintedBox(page, buttons.first());
		const block = (await page
			.locator(".postkit-content p", { hasText: ANCHOR })
			.first()
			.boundingBox())!;
		const near = (value: number, target: number) =>
			Math.abs(value - target) <= 1;
		const verdict = {
			sizes: near(grip.width, 24) && near(grip.height, 24),
			offset: near(block.x - grip.right, 6),
		};
		expect(verdict, JSON.stringify({ grip, block })).toEqual({
			sizes: true,
			offset: true,
		});
	});

	test("c · the status pill and the conflict dialog match the panel tier on screen", async ({
		page,
	}) => {
		await expectStatusPill(page);
		await waitForSaved(page);

		const dialog = await conflictDialog(page);
		const action = dialog.getByRole("button", { name: "Load from disk" });
		expectPixelConcentric(
			await measureCorner(
				page,
				"conflict bottom-right",
				dialog,
				action,
				"bottom-right",
				PANEL_TIER,
			),
			PANEL_TIER,
		);
		await page.unroute("**/_editor/save");
		await action.click();
		await expect(dialog).toHaveCount(0);
	});

	test("d · the image inspector's field labels share one start", async ({
		page,
	}) => {
		const inspector = await imageInspector(page);
		expect(await labelStarts(inspector)).toEqual(ALIGNED_LABELS);
	});

	test("f · inspector fields, switch rows included, sit 16px apart", async ({
		page,
	}) => {
		expect(await inspectorSpacing(page)).toEqual({
			Image: [],
			Callout: [],
			Embed: [],
		});
	});

	test("e · a scrolled palette keeps its hovered bottom row concentric and still scrolls", async ({
		page,
	}) => {
		test.setTimeout(150_000);
		const dialog = await palette(page);
		const list = paletteList(dialog);
		const range = await scrollRange(list);
		expect(range).toBeGreaterThan(50);
		expect(await scrollListTo(list, 50)).toBeGreaterThan(0);
		await scrollListTo(list, 0);
		expect(await wheelList(page, list, 50)).toBeGreaterThan(0);
		expect(await wheelList(page, list, range)).toBe(range);
		expect(await wheelList(page, list, -range)).toBe(0);

		const labels = await rowLabels(dialog);
		await paletteRows(dialog).first().hover();
		await page.mouse.move(0, 0);
		expect(await walkPalette(page, dialog, "ArrowDown", labels.length)).toEqual(
			[...labels.slice(1), labels[0]],
		);
		expect(
			await walkPalette(page, dialog, "ArrowUp", labels.length + 2),
		).toEqual([...labels].reverse().concat(labels.slice(-2).reverse()));
		const rules = (await readRealPost()).match(RULES)!.length;
		await page.keyboard.press("Enter");
		await expect(dialog).toHaveCount(0);
		await expect
			.poll(async () => (await readRealPost()).match(RULES)?.length)
			.toBe(rules + 1);
	});
});
