import { expect, test } from "@playwright/test";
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
	openPalette,
	openSubmenu,
	openToolbarMenu,
	second,
	openLink,
} from "../helpers/surfaces";
import {
	bodyFont,
	buttonMetrics,
	itemMetrics,
	unique,
	type ItemMetric,
} from "../helpers/styles";
import {
	BOTTOM_GAP,
	clickVisible,
	expectKeepsPlace,
	parkNearBottom,
} from "../helpers/bounds";

const TEXT_TRIGGERS = ["Text style", "Inline style"];

test.describe("pivot · panels", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("a · palette, menus and toolbar controls share one metric", async ({
		page,
	}) => {
		const font = await bodyFont(page);
		const items: ItemMetric[] = [];
		const palette = await openPalette(page);
		items.push(...(await itemMetrics(palette, '[data-slot="palette-row"]')));
		await escape(page, palette);

		const menu = await openBlockMenu(page);
		items.push(...(await itemMetrics(menu, MENU_ITEM)));
		const submenu = await openSubmenu(page);
		items.push(...(await itemMetrics(submenu, MENU_ITEM)));
		await closeSubmenu(page, submenu);
		await escape(page, menu);

		await selectText(page, fox(page));
		const controls = await buttonMetrics(toolbar(page));
		const style = await openToolbarMenu(page, "Text style");
		items.push(...(await itemMetrics(style, MENU_ITEM)));
		await escape(page, style);
		const inline = await openToolbarMenu(page, "Inline style");
		items.push(...(await itemMetrics(inline, MENU_ITEM)));
		await inline.getByRole("menuitemradio", { name: "Code" }).click();
		await expect(inline).toHaveCount(0);
		const withRemove = await openToolbarMenu(page, "Inline style");
		await expect(
			withRemove.getByRole("menuitem", { name: "Remove" }),
		).toBeVisible();
		items.push(...(await itemMetrics(withRemove, MENU_ITEM)));
		await escape(page, withRemove);

		expect(items.length).toBeGreaterThanOrEqual(40);
		expect(unique(items.map((item) => item.padding))).toEqual(["4px 8px"]);
		expect(unique(items.map((item) => item.fontSize))).toEqual(["14px"]);
		expect(unique(items.map((item) => item.fontFamily))).toEqual([font]);

		const squares = controls.filter(
			(control) => !TEXT_TRIGGERS.includes(control.label),
		);
		const triggers = controls.filter((control) =>
			TEXT_TRIGGERS.includes(control.label),
		);
		expect(squares.length).toBeGreaterThanOrEqual(4);
		expect(triggers).toHaveLength(TEXT_TRIGGERS.length);
		expect(unique(squares.map((button) => button.padding))).toEqual(["0px"]);
		expect(unique(squares.map((button) => button.width))).toEqual(["32px"]);
		expect(unique(squares.map((button) => button.height))).toEqual(["32px"]);
		expect(unique(triggers.map((button) => button.padding))).toEqual([
			"0px 6px",
		]);
		expect(unique(triggers.map((button) => button.height))).toEqual(["32px"]);
		expect(unique(controls.map((button) => button.fontSize))).toEqual(["14px"]);
		expect(unique(controls.map((button) => button.fontFamily))).toEqual([font]);
	});

	test("b · toolbar surfaces and the inspector open at the viewport bottom without scrolling", async ({
		page,
	}) => {
		const paragraph = second(page);
		expect(await parkNearBottom(paragraph)).toBeLessThanOrEqual(BOTTOM_GAP);
		await selectText(page, paragraph);
		for (const name of TEXT_TRIGGERS)
			await expectKeepsPlace(
				page,
				name,
				() => openToolbarMenu(page, name),
				page.getByRole("menu", { name }),
			);
		await expectKeepsPlace(
			page,
			"Link",
			() => openLink(page),
			page.getByRole("dialog", { name: "Link" }),
		);

		const image = page.locator(
			'.postkit-content figure[data-component="Image"] img',
		);
		const settings = page.getByRole("dialog", { name: "Image settings" });
		expect(await parkNearBottom(image)).toBeLessThanOrEqual(BOTTOM_GAP);
		await expectKeepsPlace(
			page,
			"Image settings",
			async () => {
				await clickVisible(page, image);
				await page.keyboard.press("Enter");
				await expect(
					settings.locator(":focus"),
					"↵ focuses the settings",
				).toHaveCount(1);
			},
			settings,
		);
	});
});
