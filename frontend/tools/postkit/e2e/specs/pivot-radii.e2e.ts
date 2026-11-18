import { expect, test, type Locator } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	selectText,
	toolbar,
	waitForRenders,
} from "../helpers/editor";
import {
	MENU_ITEM,
	closeSubmenu,
	escape,
	fox,
	openBlockMenu,
	openDialog,
	openLink,
	openPalette,
	openSubmenu,
	openToolbarMenu,
} from "../helpers/surfaces";
import {
	MENU_TIER,
	PANEL_TIER,
	expectConcentric,
	geometry,
	shootThemes,
	type Tier,
} from "../helpers/styles";
import { expectContained } from "../helpers/bounds";

const SHELL = '[data-slot="input-group"]';

test.describe("pivot · concentric geometry", () => {
	test.use({ deviceScaleFactor: 2 });

	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("e · content surfaces are concentric: menus 10/4/6, panels 12/6/6", async ({
		page,
	}) => {
		test.setTimeout(180_000);
		const check = async (
			name: string,
			surface: Locator,
			control: string,
			tier: Tier,
			corner: Parameters<typeof geometry>[2] = "top-left",
		) => {
			await shootThemes(page, surface, name);
			expectConcentric(name, await geometry(surface, control, corner), tier);
			await expectContained(surface, name);
		};

		const palette = await openPalette(page);
		await check("palette", palette, SHELL, MENU_TIER);
		await expect(
			palette.locator('[data-slot="palette-row"]').first(),
		).toHaveCSS("height", "44px");
		await escape(page, palette);

		const menu = await openBlockMenu(page);
		await check("block-menu", menu, MENU_ITEM, MENU_TIER);
		const submenu = await openSubmenu(page);
		await check("submenu", submenu, MENU_ITEM, MENU_TIER);
		await closeSubmenu(page, submenu);
		await escape(page, menu);

		await selectText(page, fox(page));
		await check("toolbar", toolbar(page), "[data-toolbar-item]", MENU_TIER);
		await check(
			"toolbar-end",
			toolbar(page),
			"[data-toolbar-item]",
			MENU_TIER,
			"bottom-right",
		);
		for (const name of ["Text style", "Inline style"]) {
			const surface = await openToolbarMenu(page, name);
			const slug = name.toLowerCase().replace(" ", "-");
			await check(slug, surface, MENU_ITEM, MENU_TIER);
			await escape(page, surface);
		}
		const link = await openLink(page);
		await check("link", link, "input", PANEL_TIER);
		await check("link-end", link, "button", PANEL_TIER, "top-right");
		await escape(page, link);

		const emoji = await openDialog(
			page,
			page.locator('.postkit-content [data-component="Emoji"]'),
			"Replace emoji",
		);
		await check("emoji", emoji, SHELL, PANEL_TIER);
		await escape(page, emoji);

		const inspector = await openDialog(
			page,
			page.locator('.postkit-content figure[data-component="Image"] img'),
			"Image settings",
		);
		await check("inspector", inspector, "button", PANEL_TIER, "top-right");
		await escape(page, inspector);
	});
});
