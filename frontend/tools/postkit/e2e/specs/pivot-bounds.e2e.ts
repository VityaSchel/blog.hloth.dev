import { expect, test, type Locator } from "@playwright/test";
import {
	openEditor,
	placeCaret,
	resetFixture,
	toolbar,
	waitForRenders,
} from "../helpers/editor";
import {
	closeSubmenu,
	escape,
	openSubmenu,
	openToolbarMenu,
	second,
	openBlockMenu,
	openLink,
	openPalette,
} from "../helpers/surfaces";
import {
	clickVisible,
	expectContained,
	parkNearBottom,
	parkNearTop,
	selectOnFirstLine,
} from "../helpers/bounds";

const VIEWPORTS = [
	{ width: 1280, height: 900 },
	{ width: 900, height: 700 },
];

const CORNERS = [
	{ vertical: "top", horizontal: "left", span: [0.02, 0.2] },
	{ vertical: "top", horizontal: "right", span: [0.8, 0.98] },
	{ vertical: "bottom", horizontal: "left", span: [0.02, 0.2] },
	{ vertical: "bottom", horizontal: "right", span: [0.8, 0.98] },
] as const;

const park = (target: Locator, edge: string) =>
	edge === "top" ? parkNearTop(target) : parkNearBottom(target);

for (const size of VIEWPORTS) {
	const at = `${size.width}×${size.height}`;

	test.describe(`pivot · bounds ${at}`, () => {
		test.use({ viewport: size });

		test.beforeEach(async ({ page }) => {
			await openEditor(page);
			await waitForRenders(page);
		});

		test.afterEach(async ({ page }) => {
			await resetFixture(page);
		});

		test(`e · toolbar surfaces stay inside the viewport at ${at}`, async ({
			page,
		}) => {
			for (const corner of CORNERS) {
				const where = `${corner.vertical}-${corner.horizontal} ${at}`;
				const paragraph = second(page);
				await park(paragraph, corner.vertical);
				await selectOnFirstLine(
					page,
					paragraph,
					corner.span[0],
					corner.span[1],
				);
				await expectContained(toolbar(page), `toolbar ${where}`);
				for (const name of ["Text style", "Inline style"]) {
					const menu = await openToolbarMenu(page, name);
					await expectContained(menu, `${name} ${where}`);
					await escape(page, menu);
				}
				const link = await openLink(page);
				await expectContained(link, `Link ${where}`);
				await escape(page, link);
			}
		});

		test(`e · block, emoji and inspector surfaces stay inside the viewport at ${at}`, async ({
			page,
		}) => {
			for (const vertical of ["top", "bottom"]) {
				const where = `${vertical} ${at}`;
				const block = second(page);

				await park(block, vertical);
				const palette = await openPalette(page);
				await expectContained(palette, `palette ${where}`);
				await escape(page, palette);

				await park(block, vertical);
				const menu = await openBlockMenu(page);
				await expectContained(menu, `block menu ${where}`);
				const submenu = await openSubmenu(page);
				await expectContained(submenu, `submenu ${where}`);
				await closeSubmenu(page, submenu);
				await escape(page, menu);

				const icon = page.locator('.postkit-content [data-component="Emoji"]');
				await park(icon, vertical);
				await clickVisible(page, icon);
				const emoji = page.getByRole("dialog", { name: "Replace emoji" });
				await expect(emoji).toBeVisible();
				await expectContained(emoji, `emoji ${where}`);
				await escape(page, emoji);

				const image = page.locator(
					'.postkit-content figure[data-component="Image"] img',
				);
				await park(image, vertical);
				await clickVisible(page, image);
				await page.keyboard.press("Enter");
				const inspector = page.getByRole("dialog", { name: "Image settings" });
				await expect(inspector).toBeVisible();
				await expectContained(inspector, `inspector ${where}`);
				await escape(page, inspector);
				await placeCaret(page, block);
			}

			await page.evaluate(() => window.scrollTo(0, 0));
			await page.getByRole("button", { name: "Banner settings" }).click();
			const banner = page.getByRole("dialog", { name: "Banner settings" });
			await expect(banner).toBeVisible();
			await expectContained(banner, `banner ${at}`);
			await escape(page, banner);
		});
	});
}
