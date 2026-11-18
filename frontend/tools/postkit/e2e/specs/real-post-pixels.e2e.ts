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
import {
	expectInspectorCorners,
	inspectorSpacing,
} from "../helpers/pixel-panels";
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
const ALIGNED_LABELS = { uppercase: [0, 0, 0], inline: [8, 8] };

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

	test("b · handle squares are 24px, 2px apart and 8px from the block", async ({
		page,
	}) => {
		const handle = await handleSurface(page);
		const buttons = handle.getByRole("button");
		await expect(buttons).toHaveCount(2);
		const first = await paintedBox(page, buttons.nth(0));
		const second = await paintedBox(page, buttons.nth(1));
		const block = (await page
			.locator(".postkit-content p", { hasText: ANCHOR })
			.first()
			.boundingBox())!;
		const near = (value: number, target: number) =>
			Math.abs(value - target) <= 1;
		const verdict = {
			sizes: [first.width, first.height, second.width, second.height].every(
				(size) => near(size, 24),
			),
			gap: near(second.left - first.right, 2),
			offset: near(block.x - second.right, 8),
			aligned: near(first.top, second.top),
		};
		expect(verdict, JSON.stringify({ first, second, block })).toEqual({
			sizes: true,
			gap: true,
			offset: true,
			aligned: true,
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

	test("d · the image inspector is concentric at all four corners in light and dark", async ({
		page,
	}) => {
		const inspector = await imageInspector(page);
		expect(await labelStarts(inspector)).toEqual(ALIGNED_LABELS);
		for (const scheme of ["light", "dark"] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await expectInspectorCorners(page, `image ${scheme}`, inspector);
		}
		await page.emulateMedia({ colorScheme: "light" });
	});

	test("f · inspector fields sit 8px apart and switch rows stack flush", async ({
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
